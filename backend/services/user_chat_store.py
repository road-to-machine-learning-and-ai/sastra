"""Chat turns stored in PostgreSQL.

One table (`chat_turns`) backs two things that used to live elsewhere:
- the conversation context sent to the model for a session (previously an
  unbounded in-memory dict, lost on every restart), and
- the per-user transcripts and usage stats in the admin portal (previously
  data/user_chat_history.json, rewritten in full on every message).
"""
import logging
import time
import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy import case, func, select, update

from database.models import ChatTurnDB

logger = logging.getLogger("cambo.services.user_chat_store")

# How many earlier turns of a session are sent back to the model as context.
CONTEXT_TURNS = 20


def _turn_dict(t: ChatTurnDB) -> Dict[str, Any]:
    return {
        "id": t.id,
        "timestamp": t.timestamp,
        "user_email": t.user_email,
        "session_id": t.session_id,
        "user_message": t.user_message,
        "ai_response": t.ai_response,
        "provider": t.provider,
        "model": t.model,
        "tokens_used": t.tokens_used,
        "tool_calls": t.tool_calls or [],
        "has_document": t.has_document,
    }


def _empty_summary() -> Dict[str, Any]:
    return {"total_queries": 0, "total_tokens": 0, "docs_count": 0, "last_active": None}


class UserChatStore:
    def __init__(self, session_maker=None):
        self._session_maker = session_maker

    @property
    def session_maker(self):
        if self._session_maker is None:
            from database.session import async_session_maker
            self._session_maker = async_session_maker
        return self._session_maker

    async def record_turn(
        self,
        user_email: str,
        user_message: str,
        ai_response: str,
        session_id: str = "",
        provider: str = "gemini",
        model: str = "",
        tokens_used: Optional[int] = None,
        tool_calls: Optional[List[dict]] = None,
        images: Optional[List[str]] = None,
    ) -> None:
        """Store a completed turn. Never raises: the user already has their answer."""
        if not user_message and not ai_response:
            return
        turn = ChatTurnDB(
            id=f"chat-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}",
            timestamp=time.time(),
            user_email=user_email.strip().lower(),
            session_id=session_id,
            user_message=user_message,
            ai_response=ai_response,
            images=images or [],
            provider=provider,
            model=model or "",
            tokens_used=tokens_used or (len(user_message.split()) + len(ai_response.split())),
            tool_calls=tool_calls or [],
            has_document="[DOCUMENT_GENERATED]" in ai_response,
        )
        try:
            async with self.session_maker() as s:
                s.add(turn)
                await s.commit()
        except Exception as e:
            logger.error("Failed to store chat turn: %s", e)

    async def session_history(self, session_id: str, user_email: str) -> List[Dict[str, str]]:
        """Earlier messages of this user's session, oldest first, as model context.

        Scoped to the user, so knowing someone else's session id reveals nothing.
        """
        if not session_id:
            return []
        async with self.session_maker() as s:
            rows = (await s.execute(
                select(ChatTurnDB)
                .where(
                    ChatTurnDB.session_id == session_id,
                    ChatTurnDB.user_email == user_email.strip().lower(),
                    ChatTurnDB.context_cleared.is_(False),
                )
                .order_by(ChatTurnDB.timestamp.desc())
                .limit(CONTEXT_TURNS)
            )).scalars().all()
        history: List[Dict[str, str]] = []
        for t in reversed(rows):
            # An image sent without words would otherwise be an empty message in the context.
            content = t.user_message or ("[The user sent an image]" if t.images else "")
            history.append({"role": "user", "content": content})
            history.append({"role": "assistant", "content": t.ai_response})
        return history

    async def session_messages(self, session_id: str, user_email: str) -> List[Dict[str, Any]]:
        """Earlier turns of a session as display messages (oldest first), with images.

        Unlike session_history (model context, text only), this keeps the attached
        image data URLs so the transcript can re-render previews after re-login.
        Scoped to the user, so another user's session id reveals nothing.
        """
        if not session_id:
            return []
        async with self.session_maker() as s:
            rows = (await s.execute(
                select(ChatTurnDB)
                .where(
                    ChatTurnDB.session_id == session_id,
                    ChatTurnDB.user_email == user_email.strip().lower(),
                )
                .order_by(ChatTurnDB.timestamp.asc())
            )).scalars().all()
        messages: List[Dict[str, Any]] = []
        for t in rows:
            user_msg: Dict[str, Any] = {
                "role": "user",
                "content": t.user_message,
                "timestamp": t.timestamp,
            }
            if t.images:
                user_msg["images"] = t.images
            messages.append(user_msg)
            messages.append({
                "role": "assistant",
                "content": t.ai_response,
                "timestamp": t.timestamp,
            })
        return messages

    async def latest_turn(self, session_id: str, user_email: str) -> Optional[Dict[str, Any]]:
        """This user's latest turn in a session that's still in the model's context, or None."""
        if not session_id:
            return None
        async with self.session_maker() as s:
            row = (await s.execute(
                select(ChatTurnDB)
                .where(
                    ChatTurnDB.session_id == session_id,
                    ChatTurnDB.user_email == user_email.strip().lower(),
                    ChatTurnDB.context_cleared.is_(False),
                )
                .order_by(ChatTurnDB.timestamp.desc())
                .limit(1)
            )).scalars().first()
        return {**_turn_dict(row), "has_images": bool(row.images)} if row else None

    async def drop_latest_turn(self, session_id: str, user_email: str, user_message: str) -> bool:
        """Delete the session's latest turn when it's an answer to `user_message` (it's being
        regenerated: the new answer replaces it in the context and the transcript)."""
        turn = await self.latest_turn(session_id, user_email)
        if turn is None or turn["user_message"] != user_message:
            return False
        async with self.session_maker() as s:
            row = await s.get(ChatTurnDB, turn["id"])
            if row is not None:
                await s.delete(row)
                await s.commit()
        return True

    async def clear_session_context(self, session_id: str, user_email: str) -> None:
        """Stop sending a session's turns to the model; the admin transcript keeps them."""
        async with self.session_maker() as s:
            await s.execute(
                update(ChatTurnDB)
                .where(ChatTurnDB.session_id == session_id, ChatTurnDB.user_email == user_email.strip().lower())
                .values(context_cleared=True)
            )
            await s.commit()

    async def get_user_chats(self, user_email: str, limit: int = 150) -> List[Dict[str, Any]]:
        """Most recent turns first."""
        async with self.session_maker() as s:
            rows = (await s.execute(
                select(ChatTurnDB)
                .where(ChatTurnDB.user_email == user_email.strip().lower())
                .order_by(ChatTurnDB.timestamp.desc())
                .limit(limit)
            )).scalars().all()
        return [_turn_dict(t) for t in rows]

    async def get_summaries(self, emails: Optional[List[str]] = None) -> Dict[str, Dict[str, Any]]:
        """Usage stats per email in one query (for the admin user list)."""
        stmt = select(
            ChatTurnDB.user_email,
            func.count(),
            func.coalesce(func.sum(ChatTurnDB.tokens_used), 0),
            func.sum(case((ChatTurnDB.has_document.is_(True), 1), else_=0)),
            func.max(ChatTurnDB.timestamp),
        ).group_by(ChatTurnDB.user_email)
        if emails is not None:
            stmt = stmt.where(ChatTurnDB.user_email.in_([e.strip().lower() for e in emails]))
        async with self.session_maker() as s:
            rows = (await s.execute(stmt)).all()
        return {
            email: {
                "total_queries": int(count),
                "total_tokens": int(tokens or 0),
                "docs_count": int(docs or 0),
                "last_active": last,
            }
            for email, count, tokens, docs, last in rows
        }

    async def get_user_summary(self, user_email: str) -> Dict[str, Any]:
        email = user_email.strip().lower()
        return (await self.get_summaries([email])).get(email, _empty_summary())


user_chat_store = UserChatStore()
