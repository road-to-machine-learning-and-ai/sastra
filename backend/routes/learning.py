"""Learning: majors, roadmaps (as mind maps) and AI lessons with follow-up questions.

    GET  /api/learn/majors                  -> the majors, with how many lessons each has
    GET  /api/learn/majors/{id}?language=km -> {major, tree, ready: [topics with a written lesson]}
    POST /api/learn/lesson                  -> SSE: the lesson for a topic (written once, then kept)
    POST /api/learn/ask                     -> SSE: an answer to a follow-up question about a lesson

Streams send `data: {"content": …}` chunks, then `data: {"done": true, "cached": …}`, or
`data: {"error": …}`.
"""
import asyncio
import json
import logging
from typing import Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from config import settings
from prompts.khmer_linguistics import sanitize_unwanted_thai
from routes.auth import require_user
from services import learning
from services.request_context import current_user

logger = logging.getLogger("cambo.routes.learning")
router = APIRouter(prefix="/api/learn", tags=["learning"])

Language = Literal["km", "en", "fr", "zh"]
_ID = r"^[a-z0-9-]{1,64}$"
# One writer per lesson at a time: a second learner opening the same new topic waits for it.
_writing: Dict[str, asyncio.Lock] = {}


class LessonRequest(BaseModel):
    major: str = Field(..., pattern=_ID)
    topic: str = Field(..., pattern=_ID)
    language: Language = "km"


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=6000)


class AskRequest(LessonRequest):
    question: str = Field(..., min_length=1, max_length=2000)
    history: List[Turn] = Field(default_factory=list, max_length=12)


def _topic_or_404(major: str, topic: str) -> learning.Topic:
    found = learning.find_topic(major, topic) if learning.roadmap(major) else None
    if found is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    return found


def _event(payload: dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _provider():
    from providers.factory import provider_factory

    return provider_factory.get(settings.default_provider)


@router.get("/majors")
async def list_majors(user: dict = Depends(require_user)):
    return [{**m, "lessons": learning.lesson_count(m["id"])} for m in learning.majors()]


@router.get("/majors/{major_id}")
async def get_major(major_id: str, language: Language = "km", user: dict = Depends(require_user)):
    info = learning.major_info(major_id)
    tree = learning.roadmap(major_id)
    if info is None or tree is None:
        raise HTTPException(status_code=404, detail="This major isn't available yet")
    ready = await learning.lesson_store.topics_with_lessons(major_id, language)
    return {"major": {**info, "lessons": learning.lesson_count(major_id)}, "tree": tree, "ready": ready}


@router.post("/lesson")
async def lesson(req: LessonRequest, user: dict = Depends(require_user)):
    topic = _topic_or_404(req.major, req.topic)

    async def stream():
        current_user.set(user)
        try:
            kept = await learning.lesson_store.get(req.major, req.topic, req.language)
            if kept:
                yield _event({"content": kept})
                yield _event({"done": True, "cached": True})
                return
            lock = _writing.setdefault(f"{req.major}|{req.topic}|{req.language}", asyncio.Lock())
            async with lock:
                # Written by someone else while this request waited.
                kept = await learning.lesson_store.get(req.major, req.topic, req.language)
                if kept:
                    yield _event({"content": kept})
                    yield _event({"done": True, "cached": True})
                    return
                parts: List[str] = []
                async for chunk in _provider().ask_stream(
                    message=learning.lesson_prompt(req.major, topic, req.language),
                    mode="learn",
                    response_language=req.language,
                ):
                    chunk = sanitize_unwanted_thai(chunk)
                    parts.append(chunk)
                    yield _event({"content": chunk})
                content = "".join(parts).strip()
                # Keep only a real lesson (not an error message or a cut-off reply).
                if len(content) >= 400:
                    await learning.lesson_store.save(req.major, req.topic, req.language, content, settings.gemini_model)
            yield _event({"done": True, "cached": False})
        except Exception as e:
            logger.warning("Lesson %s/%s failed: %s", req.major, req.topic, e)
            yield _event({"error": "The lesson couldn't be written right now. Please try again in a moment."})

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


@router.post("/ask")
async def ask(req: AskRequest, user: dict = Depends(require_user)):
    topic = _topic_or_404(req.major, req.topic)

    async def stream():
        current_user.set(user)
        try:
            kept = await learning.lesson_store.get(req.major, req.topic, req.language) or ""
            async for chunk in _provider().ask_stream(
                message=req.question,
                history=[t.model_dump() for t in req.history],
                mode="learn",
                rag_context=learning.ask_context(req.major, topic, kept),
                response_language=req.language,
            ):
                yield _event({"content": sanitize_unwanted_thai(chunk)})
            yield _event({"done": True})
        except Exception as e:
            logger.warning("Learning question on %s/%s failed: %s", req.major, req.topic, e)
            yield _event({"error": "The answer couldn't be written right now. Please try again in a moment."})

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
