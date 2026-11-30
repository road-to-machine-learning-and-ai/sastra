import time
import uuid
import logging
import httpx
from typing import NamedTuple, Optional
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from models.schemas import Question, Answer, ChatRequest, ChatResponse, SuggestionsRequest, ToolCallRecord
from services.user_chat_store import user_chat_store
from services.provider_manager import provider_manager
from services.rag_store import rag_store
from services.rag_context import build_context
from services.context_refs import reference_context
from config import settings
from prompts.khmer_linguistics import sanitize_unwanted_thai
from prompts.builder import resolve_reply_language
from routes.auth import require_user
from services.request_context import current_user, can_access_document

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["chat"])


def _ai_error(e: Exception) -> HTTPException:
    msg = str(e)
    if "weekly usage limit" in msg.lower() or "ollama.com/upgrade" in msg.lower():
        return HTTPException(
            status_code=429,
            detail="Ollama Cloud weekly usage limit reached for this account. Please switch to Gemini 4 Hydrogen or a local Ollama model in AI Providers."
        )
    if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower():
        return HTTPException(status_code=429, detail="API rate limit or quota exceeded. Please switch provider or try again later.")
    if "401" in msg or "API key" in msg or "PERMISSION_DENIED" in msg:
        return HTTPException(status_code=401, detail="Invalid API key or unauthorized. Check your settings.")
    if "Connection refused" in msg or "ConnectError" in msg:
        return HTTPException(status_code=503, detail="Provider unreachable. Make sure Ollama is running (`ollama serve` on localhost:11434).")
    if "Embedding model unavailable" in msg:
        return HTTPException(status_code=503, detail="RAG embeddings unavailable — embedding model is not loaded.")
    # Handle Google API 503 errors (model experiencing high demand)
    if "503" in msg or "UNAVAILABLE" in msg or "high demand" in msg.lower():
        return HTTPException(
            status_code=503,
            detail="The AI model is currently experiencing high demand. This is usually temporary — please try again in a moment or switch to another provider."
        )
    if isinstance(e, httpx.ReadTimeout):
        return HTTPException(status_code=504, detail="Model response timed out. The cloud model may still be loading — try again.")
    if isinstance(e, RuntimeError):
        return HTTPException(status_code=500, detail=str(e))
    logger.exception("Unhandled chat error")
    return HTTPException(status_code=500, detail=f"Chat error: {str(e)}")


def _visible_doc_ids(doc_ids: list, user: dict) -> list:
    """Drop document ids the user isn't allowed to read."""
    visible = []
    for doc_id in doc_ids:
        meta = rag_store.get(doc_id)
        if meta and can_access_document(user, meta.metadata):
            visible.append(doc_id)
    return visible


# Whole Files documents go to the model (a summary needs all of it), within these limits.
WORKSPACE_DOC_MAX_CHARS = 60_000
WORKSPACE_TOTAL_MAX_CHARS = 150_000


class WorkspaceContext(NamedTuple):
    text: str = ""
    attached_names: tuple = ()  # documents that came with this very message


def _attached_now(req: ChatRequest) -> list:
    """The documents that came with this message. Clients that predate `attached_file_ids`
    don't send it at all; for them every listed document belongs to this message, as before.
    (The web app always sends it — empty for a follow-up — to tell the two apart.)"""
    if "attached_file_ids" in req.model_fields_set:
        return req.attached_file_ids
    return req.workspace_file_ids


def _attachment_note(names: tuple) -> Optional[str]:
    """Added to the model's copy of the user's message (never to the saved one or to intent
    detection): the clearest signal that a bare "summarise" means the attached document."""
    if not names:
        return None
    return "[Attached to this message: " + ", ".join(f"«{n}»" for n in names) + "]"


async def _workspace_context(file_ids: list, user: dict, attached_now: list = (), question: str = "") -> WorkspaceContext:
    """The full text of the user's own Files documents named in the request.

    `attached_now` are the ones that came with this very message; the rest were attached earlier
    in the conversation. The model is told which is which, so a bare "summarise" sent with a
    document means that document — not whatever the conversation was about before.

    Files that belong to someone else, are missing, or aren't transcribed yet are skipped,
    so a stale selection never fails the chat."""
    if not file_ids and not attached_now:
        return WorkspaceContext()
    from services.document_fit import fit_document
    from services.workspace_content import content_to_markdown
    from services.workspace_store import workspace_repo

    parts: list = []
    current_names: list = []
    total = 0
    for file_id in dict.fromkeys([*attached_now, *file_ids]):  # this message's first, no repeats
        rec = await workspace_repo.get_file(user["id"], file_id)
        if not rec or rec["file"]["status"] != "ready" or not rec["content"]:
            continue
        text = content_to_markdown(rec["content"], "md").strip()
        room = min(WORKSPACE_DOC_MAX_CHARS, WORKSPACE_TOTAL_MAX_CHARS - total)
        if not text or room <= 0:
            continue
        name = rec["file"]["name"]
        full_length = len(text)
        text, trimmed = fit_document(text, room, question)
        if trimmed:
            text = (
                f"[NOTE: «{name}» is long ({full_length:,} characters), so only the parts most relevant to the "
                "user's question are included below; […] marks text that was left out. Begin your answer "
                "with one short sentence telling the user that you read only part of this long document, and "
                "if they asked for a summary of the whole document, say it covers only these parts and "
                "suggest asking about specific sections.]\n\n" + text
            )
        total += len(text)
        if file_id in attached_now:
            current_names.append(name)
            parts.append(f"### Document attached to the user's latest message: {name}\n\n{text}")
        else:
            parts.append(f"### Document attached earlier in this conversation: {name}\n\n{text}")
    if not parts:
        return WorkspaceContext()
    lead = ""
    if current_names:
        names = ", ".join(f"«{n}»" for n in current_names)
        lead = (
            f"THE USER ATTACHED {names} TO THEIR LATEST MESSAGE. That message is about this document "
            "unless it plainly asks about something else: a short request such as \"summarise\", "
            "\"translate\", \"explain\" or \"what is this?\" means do it for this document — not for "
            "an earlier topic of the conversation.\n\n"
        )
    return WorkspaceContext(lead + WORKSPACE_DOC_GUIDE + "\n\n" + "\n\n".join(parts), tuple(current_names))


# The general document rules are written for short retrieved passages; attached Files are whole
# documents, and a summary of one should read like one: complete, in order, and faithful.
WORKSPACE_DOC_GUIDE = (
    "ATTACHED DOCUMENTS — the complete text of files the user attached to this conversation "
    "(whole documents, not search excerpts). Use them for any question about \"this document\", "
    "\"the file\" or what it says. They stay attached for the whole conversation, so a question "
    "that isn't about them (a greeting, another topic) gets a normal answer, without mentioning "
    "the documents.\n"
    "When asked to summarise:\n"
    "- Open with one sentence on what the document is (its title and type).\n"
    "- Cover every major section, in the document's own order; don't skip the later ones.\n"
    "- Keep the key names, dates and figures exactly as the document gives them.\n"
    "- Add nothing the document doesn't say; if something asked about isn't in it, say so.\n"
    "- Finish with the content itself — no letter-style sign-off or signature."
)


def _join_context(*parts: str) -> Optional[str]:
    return "\n\n".join(p for p in parts if p) or None


def _retrieve_rag(req: ChatRequest, doc_ids: list) -> dict:
    if not doc_ids:
        return {"context": "", "citations": []}
    try:
        hits = rag_store.search(doc_ids, req.message)
    except Exception as e:
        logger.warning("RAG retrieval failed: %s", e)
        return {"context": "", "citations": []}
    return build_context(hits)


@router.get("/models")
async def get_available_models():
    """Retrieve all discovered AI models (Gemini, local Ollama models, and cloud models)."""
    from providers.factory import provider_factory
    return await provider_factory.discover_all_models()


@router.post("/ask", response_model=Answer)
async def ask(q: Question, user: dict = Depends(require_user)):
    current_user.set(user)
    try:
        result = await provider_manager.ask(q.question)
        if "answer" in result:
            result["answer"] = sanitize_unwanted_thai(result["answer"], user_prompt=q.question)
        return Answer(**result)
    except Exception as e:
        raise _ai_error(e) from e


@router.post("/chat/stream")
async def chat_stream(req: ChatRequest, user: dict = Depends(require_user)):
    import json
    from services.telemetry_service import telemetry_service

    # Identity comes from the verified token, never from the request body.
    user_email = user["email"]
    async def generate():
        current_user.set(user)  # lets model-invoked tools scope reads to this user
        try:
            session_id = req.session_id or str(uuid.uuid4())
            yield f"data: {json.dumps({'session_id': session_id, 'stage': 'preparing'})}\n\n"
            if req.regenerate and req.session_id:
                # The answer being replaced mustn't stay in the context (or the transcript).
                await user_chat_store.drop_latest_turn(session_id, user_email, req.message)
            history = await user_chat_store.session_history(session_id, user_email)

            if req.workspace_file_ids or req.context_refs:
                yield f"data: {json.dumps({'stage': 'reading_document'})}\n\n"
            workspace = await _workspace_context(req.workspace_file_ids, user, _attached_now(req), req.message)
            reply_language = resolve_reply_language(req.message, req.response_language)
            mentioned = await reference_context(req.context_refs, reply_language)
            workspace_text = _join_context(workspace.text, mentioned.text) or ""
            doc_ids = _visible_doc_ids(req.get_document_ids(), user)
            if doc_ids:
                yield f"data: {json.dumps({'stage': 'searching'})}\n\n"
            rag = _retrieve_rag(req, doc_ids)
            provider = req.provider or settings.default_provider

            yield f"data: {json.dumps({'stage': 'analyzing_document' if workspace_text or doc_ids else 'generating'})}\n\n"

            start_t = time.perf_counter()
            full_answer = []
            async for chunk in provider_manager.ask_stream(
                req.message,
                history=history,
                mode=req.mode,
                provider=provider,
                model=req.model,
                image_data=req.get_image_data(),
                image_urls=[str(u) for u in req.image_urls],
                document_ids=doc_ids,
                rag_context=_join_context(workspace_text, rag["context"]),
                use_tools=req.use_tools,
                response_language=reply_language,
                attachment_note=_attachment_note(workspace.attached_names + mentioned.attached_names),
            ):
                cleaned_chunk = sanitize_unwanted_thai(chunk, user_prompt=req.message)
                full_answer.append(cleaned_chunk)
                yield f"data: {json.dumps({'content': cleaned_chunk})}\n\n"

            elapsed_ms = (time.perf_counter() - start_t) * 1000
            answer = sanitize_unwanted_thai("".join(full_answer), user_prompt=req.message)
            if not answer.strip():
                yield f"data: {json.dumps({'error': 'The AI model returned an empty response. Please try again.'})}\n\n"
                return

            # Persist the turn: future context for this session + admin transcript.
            await user_chat_store.record_turn(
                user_email=user_email,
                user_message=req.message,
                ai_response=answer,
                session_id=session_id,
                provider=provider,
                model=req.model or "",
                images=req.get_image_data(),
            )
            telemetry_service.record_activity(
                action="chat.stream",
                user_email=user_email,
                provider=provider,
                latency_ms=elapsed_ms,
            )

            yield f"data: {json.dumps({'done': True, 'citations': rag.get('citations', [])})}\n\n"
        except Exception as e:
            logger.error("Stream generation failed: %s", e, exc_info=True)
            exc = _ai_error(e)
            yield f"data: {json.dumps({'error': exc.detail})}\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream")


@router.post("/chat", response_model=ChatResponse)
async def chat(req: ChatRequest, user: dict = Depends(require_user)):
    from services.telemetry_service import telemetry_service

    # Identity comes from the verified token, never from the request body.
    user_email = user["email"]
    current_user.set(user)  # lets model-invoked tools scope reads to this user

    try:
        session_id = req.session_id or str(uuid.uuid4())
        history = await user_chat_store.session_history(session_id, user_email)

        # RAG grounding, plus any whole Files documents the message is about
        rag = _retrieve_rag(req, _visible_doc_ids(req.get_document_ids(), user))
        workspace = await _workspace_context(req.workspace_file_ids, user, _attached_now(req), req.message)
        mentioned = await reference_context(req.context_refs, resolve_reply_language(req.message, req.response_language))
        workspace_text = _join_context(workspace.text, mentioned.text) or ""
        provider = req.provider or settings.default_provider

        start_t = time.perf_counter()
        result = await provider_manager.ask(
            req.message, history=history, mode=req.mode, provider=provider,
            image_data=req.image_data, image_urls=[str(u) for u in req.image_urls],
            rag_context=_join_context(workspace_text, rag["context"]), use_tools=req.use_tools,
            response_language=resolve_reply_language(req.message, req.response_language),
        )
        elapsed_ms = (time.perf_counter() - start_t) * 1000
        result["answer"] = sanitize_unwanted_thai(result.get("answer", ""), user_prompt=req.message)

        # Persist the turn: future context for this session + admin transcript.
        await user_chat_store.record_turn(
            user_email=user_email,
            user_message=req.message,
            ai_response=result["answer"],
            session_id=session_id,
            provider=provider,
            model=result.get("model", ""),
            tokens_used=result.get("tokens_used"),
            tool_calls=result.get("tool_calls"),
            images=req.get_image_data(),
        )
        telemetry_service.record_activity(
            action="chat.query",
            user_email=user_email,
            provider=provider,
            latency_ms=elapsed_ms,
        )

        return ChatResponse(
            reply=result["answer"],
            model=result["model"],
            session_id=session_id,
            tokens_used=result.get("tokens_used"),
            tool_calls=[ToolCallRecord(**t) for t in result.get("tool_calls", [])],
            citations=rag["citations"],
        )
    except Exception as e:
        raise _ai_error(e) from e


@router.post("/chat/suggestions")
async def chat_suggestions(req: SuggestionsRequest, user: dict = Depends(require_user)):
    """Quick actions and follow-up questions for the latest turn of one of the user's conversations."""
    from services import chat_suggestions as suggestions

    try:
        return await suggestions.suggestions_for(
            user["email"],
            req.session_id,
            user_message_start=req.user_message_start,
            reply_language=req.reply_language,
            refresh=req.refresh,
            exclude=req.exclude,
            context=req.context,
        )
    except suggestions.NoTurn:
        raise HTTPException(status_code=404, detail="No reply to suggest from yet.")
    except suggestions.StaleTurn:
        raise HTTPException(status_code=409, detail="The conversation has moved on.")
    except suggestions.TooManyRequests:
        raise HTTPException(status_code=429, detail="Too many suggestion requests. Try again in a few minutes.")


@router.delete("/chat/{session_id}")
async def clear_chat(session_id: str, user: dict = Depends(require_user)):
    await user_chat_store.clear_session_context(session_id, user["email"])
    return {"message": "Session cleared", "session_id": session_id}


@router.get("/chat/{session_id}/messages")
async def get_chat_messages(session_id: str, user: dict = Depends(require_user)):
    """The session's turns as display messages (with image attachments).

    The frontend uses this to restore the transcript — including image previews —
    after a logout/login or on another device, instead of relying only on the
    localStorage cache (which strips image data to stay under the size quota).
    """
    messages = await user_chat_store.session_messages(session_id, user["email"])
    return {"session_id": session_id, "messages": messages}


@router.get("/providers")
async def list_providers():
    return {
        "providers": ["gemini", "ollama", "ollama-cloud"],
        "default": settings.default_provider,
    }


# Letter-by-letter Khmer phonetic pronunciation map for uppercase English letters
KHMER_LETTER_SOUNDS = {
    "A": "អេ", "B": "ប៊ី", "C": "ស៊ី", "D": "ឌី", "E": "អ៊ី",
    "F": "អែហ្វ", "G": "ជី", "H": "អេច", "I": "អាយ", "J": "ជេ",
    "K": "ខេ", "L": "អែល", "M": "អឹម", "N": "អិន", "O": "អូ",
    "P": "ភី", "Q": "គ្យូ", "R": "អ័រ", "S": "អេស", "T": "ធី",
    "U": "យូ", "V": "វី", "W": "ដាប់ប៊លយូ", "X": "អិច", "Y": "វ៉ាយ",
    "Z": "ហ្ស៊ិត",
}

# Well-known Cambodian & tech institutional acronyms
CUSTOM_ACRONYMS = {
    r"\bSastra\s+AI\b": "សាស្ត្រា អេអាយ",
    r"\bPNC\b": "ភី អិន ស៊ី",
    r"\bSKAI\b": "អេស ខេ អេ អាយ",
    r"\bABA\b": "អេ ប៊ី អេ",
    r"\bAI\b": "អេអាយ",
    r"\bKHQR\b": "ខេអេក្យូអ័រ",
    r"\bUSD\b": "ដុល្លារ",
    r"\bKHR\b": "រៀល",
    r"\bUNESCO\b": "យូណេស្កូ",
    r"\bNBC\b": "ធនាគារជាតិ",
    r"\bCADT\b": "ស៊ី អេ ឌី ធី",
    r"\bRUPP\b": "អ័រ យូ ភី ភី",
    r"\bITC\b": "អាយ ធី ស៊ី",
    r"\bEDC\b": "អ៊ី ឌី ស៊ី",
    r"\bMoEYS\b": "ក្រសួងអប់រំ",
    r"\bMOEYS\b": "ក្រសួងអប់រំ",
    r"\bMLVT\b": "ក្រសួងការងារ",
    r"\bMPTC\b": "ក្រសួងប្រៃសណីយ៍",
    r"\bMEF\b": "ក្រសួងសេដ្ឋកិច្ច",
    r"\bMISTI\b": "ក្រសួងឧស្សាហកម្ម",
    r"\bPDF\b": "ភី ឌី អែហ្វ",
    r"\bHTML\b": "អេច ធី អឹម អែល",
    r"\bCSS\b": "ស៊ី អេស អេស",
    r"\bJS\b": "ជេ អេស",
    r"\bAPI\b": "អេ ភី អាយ",
    r"\bSDK\b": "អេស ឌី ខេ",
    r"\bUI\b": "យូ អាយ",
    r"\bUX\b": "យូ អិច",
    r"\bIT\b": "អាយ ធី",
    r"\bCPU\b": "ស៊ី ភី យូ",
    r"\bRAM\b": "រ៉េម",
    r"\bROM\b": "រ៉ូម",
    r"\bURL\b": "យូ អ័រ អែល",
    r"\bID\b": "អាយ ឌី",
    r"\bSMS\b": "អេស អឹម អេស",
    r"\bSOS\b": "អេស អូ អេស",
    r"\bWiFi\b": "វ៉ាយហ្វាយ",
    r"\bWIFI\b": "វ៉ាយហ្វាយ",
    r"\bUSB\b": "យូ អេស ប៊ី",
}


def _normalize_speech_text(text: str) -> str:
    import re
    # 1. Strip markdown code blocks and inline code
    t = re.sub(r"```[\s\S]*?```", " ", text)
    t = re.sub(r"`([^`]+)`", r"\1", t)
    # 2. Strip images and links
    t = re.sub(r"!\[(.*?)\]\(.*?\)", r"\1", t)
    t = re.sub(r"\[(.*?)\]\(.*?\)", r"\1", t)
    # 3. Strip URLs
    t = re.sub(r"https?://\S+", " ", t)
    # 4. Strip markdown headers, blockquotes, horizontal rules
    t = re.sub(r"#{1,6}\s*", "", t)
    t = re.sub(r"^\s*>\s*", "", t, flags=re.MULTILINE)
    t = re.sub(r"^\s*[-*_]{3,}\s*$", "", t, flags=re.MULTILINE)
    # 5. Strip table pipes and markdown list bullets
    t = re.sub(r"\|", " ", t)
    t = re.sub(r"^\s*[-*+]\s+", "", t, flags=re.MULTILINE)
    t = re.sub(r"^\s*\d+\.\s+", "", t, flags=re.MULTILINE)
    # 6. Strip bold, italic, strikethrough markdown
    t = re.sub(r"(\*\*|__)(.*?)\1", r"\2", t)
    t = re.sub(r"(\*|_)(.*?)\1", r"\2", t)
    t = re.sub(r"~~(.*?)~~", r"\1", t)
    # 7. Strip decorative emojis and pictographs
    t = re.sub(r"[\U00010000-\U0010ffff]", "", t)
    t = re.sub(r"[\u2600-\u27BF\u2300-\u23FF]", "", t)

    # 8. Khmer-only rewrites. English or Chinese text is read by a voice for that language,
    # which says "Dr." or "PDF" correctly itself; Khmerising it would garble the reading.
    has_khmer = bool(re.search(r"[\u1780-\u17FF]", t))
    if not has_khmer:
        return _one_sentence_per_line(t)

    # 9. Honorific pronouns & titles (Mr. -> លោក, Ms./Miss -> កញ្ញា, Mrs. -> លោកស្រី, Dr. -> លោកបណ្ឌិត)
    t = re.sub(r"\bMr\.?\s+", "លោក ", t, flags=re.IGNORECASE)
    t = re.sub(r"\bMrs\.?\s+", "លោកស្រី ", t, flags=re.IGNORECASE)
    t = re.sub(r"\bMs\.?\s+", "កញ្ញា ", t, flags=re.IGNORECASE)
    t = re.sub(r"\bMiss\s+", "កញ្ញា ", t, flags=re.IGNORECASE)
    t = re.sub(r"\bDr\.?\s+", "លោកបណ្ឌិត ", t, flags=re.IGNORECASE)
    t = re.sub(r"\bProf\.?\s+", "សាស្ត្រាចារ្យ ", t, flags=re.IGNORECASE)

    # Standalone pronouns without trailing space
    t = re.sub(r"\bMr\.?\b", "លោក", t, flags=re.IGNORECASE)
    t = re.sub(r"\bMrs\.?\b", "លោកស្រី", t, flags=re.IGNORECASE)
    t = re.sub(r"\bMs\.?\b", "កញ្ញា", t, flags=re.IGNORECASE)
    t = re.sub(r"\bMiss\b", "កញ្ញា", t, flags=re.IGNORECASE)
    t = re.sub(r"\bDr\.?\b", "លោកបណ្ឌិត", t, flags=re.IGNORECASE)
    t = re.sub(r"\bProf\.?\b", "សាស្ត្រាចារ្យ", t, flags=re.IGNORECASE)

    # 10. Known institutional and specialized acronyms
    for pat, rep in CUSTOM_ACRONYMS.items():
        t = re.sub(pat, rep, t, flags=re.IGNORECASE)

    # 11. Read any remaining uppercase acronyms (2 to 7 letters) letter-by-letter in Khmer
    # e.g., PNC -> ភី អិន ស៊ី, SKAI -> អេស ខេ អេ អាយ, ABA -> អេ ប៊ី អេ
    def _spell_letter_by_letter(m):
        word = m.group(0)
        # Skip if word is already a known Khmer string
        if any("\u1780" <= c <= "\u17FF" for c in word):
            return word
        sounds = [KHMER_LETTER_SOUNDS.get(c, c) for c in word]
        return " ".join(sounds)

    t = re.sub(r"\b[A-Z]{2,7}\b", _spell_letter_by_letter, t)

    # 12. Pauses + whitespace
    return _one_sentence_per_line(t)


# Characters that already end a spoken phrase (Khmer, Latin and CJK punctuation).
_PHRASE_END = "។៕?!.:;…,!?。！？；：、"


def _one_sentence_per_line(text: str) -> str:
    """Turn each line (heading, list item, paragraph) into its own spoken sentence.

    Speech voices only pause and drop their tone at sentence punctuation. Markdown structure
    has none, so without this a heading runs straight into the next sentence and a list is
    read as one breathless phrase. Lines without closing punctuation get the script's full
    stop (។ for Khmer, 。 for Chinese, . otherwise); then the lines are joined into one text.
    """
    import re

    sentences = []
    for line in text.split("\n"):
        line = re.sub(r"\s+", " ", line).strip()
        if not line:
            continue
        if line[-1] not in _PHRASE_END:
            if re.search(r"[\u1780-\u17FF]", line):
                line += "។"
            elif re.search(r"[\u3400-\u4dbf\u4e00-\u9fff]", line):
                line += "。"
            else:
                line += "."
        sentences.append(line)
    return " ".join(sentences)


# Persona → Microsoft neural voice. Microsoft has only two Khmer voices (Piseth, Sreymom), so
# personas are those voices with small pitch/rate changes. Kept small on purpose: shifting a
# neural voice's pitch much past ~7% (≈8 Hz for Piseth, ≈12 Hz for Sreymom) or its speed past
# ~10% makes it sound processed rather than human. Elders and the monk speak slower and
# lower; the presenter, the youth and the child a little brighter and quicker.
TTS_VOICE_PROFILES = {
    # Standard base voices
    "km-KH-PisethNeural": {"base": "km-KH-PisethNeural", "rate": "+0%", "pitch": "+0Hz"},
    "km-KH-SreymomNeural": {"base": "km-KH-SreymomNeural", "rate": "+0%", "pitch": "+0Hz"},
    "en-US-AvaNeural": {"base": "en-US-AvaNeural", "rate": "+0%", "pitch": "+0Hz"},
    # Khmer personas
    "prof-chan": {"base": "km-KH-PisethNeural", "rate": "-6%", "pitch": "-5Hz"},       # សាស្ត្រាចារ្យ ច័ន្ទ (Senior Professor)
    "teacher-sokha": {"base": "km-KH-PisethNeural", "rate": "+4%", "pitch": "+2Hz"},   # លោកគ្រូ សុខា (Tech & STEM Educator)
    "teacher-bopha": {"base": "km-KH-SreymomNeural", "rate": "-3%", "pitch": "+4Hz"},  # អ្នកគ្រូ បុប្ផា (Khmer Literature Teacher)
    "monk-dhammo": {"base": "km-KH-PisethNeural", "rate": "-10%", "pitch": "-6Hz"},    # ព្រះតេជគុណ ធម្មរង្សី (Peaceful Dhamma Talk)
    "news-sopheap": {"base": "km-KH-SreymomNeural", "rate": "+5%", "pitch": "+6Hz"},   # កញ្ញា សុភាព (Professional Presenter)
    "biz-vaddhana": {"base": "km-KH-PisethNeural", "rate": "+5%", "pitch": "-2Hz"},    # លោក វឌ្ឍនា (Entrepreneur / Executive)
    "youth-dara": {"base": "km-KH-PisethNeural", "rate": "+8%", "pitch": "+6Hz"},      # យុវជន តារា (Energetic Modern Youth)
    "young-devi": {"base": "km-KH-SreymomNeural", "rate": "+4%", "pitch": "+12Hz"},    # កុមារី ទេវី (Curious Young Learner)
    "grandpa-kong": {"base": "km-KH-PisethNeural", "rate": "-10%", "pitch": "-8Hz"},   # លោកតា គង់ (Elder Historian & Storyteller)
    "grandma-mao": {"base": "km-KH-SreymomNeural", "rate": "-9%", "pitch": "-6Hz"},    # លោកយាយ ម៉ៅ (Gentle Folk Storyteller)
    # Custom Professor Alias
    "custom-professor": {"base": "km-KH-PisethNeural", "rate": "-6%", "pitch": "-5Hz"},
}

# The voice that reads each script, by the persona's gender. The English ones are Microsoft's
# "Multilingual" voices — its most conversational — which also detect and read French etc.
_VOICE_BY_SCRIPT = {
    "khmer": {"male": "km-KH-PisethNeural", "female": "km-KH-SreymomNeural"},
    "chinese": {"male": "zh-CN-YunxiNeural", "female": "zh-CN-XiaoxiaoNeural"},
    "latin": {"male": "en-US-AndrewMultilingualNeural", "female": "en-US-AvaMultilingualNeural"},
}
_FEMALE_VOICES = ("Sreymom", "Ava", "Emma", "Xiaoxiao", "Vivienne")


def _tts_voice(voice_id: Optional[str], text: str) -> tuple[str, str, str]:
    """(voice, rate, pitch) for reading `text` with the user's chosen persona.

    The persona sets the gender and the subtle rate/pitch; the text's script picks the voice,
    so an English or Chinese reply isn't read with a Khmer accent (or Khmer with an English
    one). An unlisted raw "…Neural" voice name is an explicit choice and is used as given.
    """
    import re

    profile = TTS_VOICE_PROFILES.get(voice_id or "")
    if profile is None:
        if voice_id and voice_id.endswith("Neural"):
            return voice_id, "+0%", "+0Hz"
        profile = TTS_VOICE_PROFILES["km-KH-PisethNeural"]
    gender = "female" if any(name in profile["base"] for name in _FEMALE_VOICES) else "male"
    if re.search(r"[\u1780-\u17FF]", text):
        script = "khmer"
    elif re.search(r"[\u3400-\u4dbf\u4e00-\u9fff]", text):
        script = "chinese"
    else:
        script = "latin"
    return _VOICE_BY_SCRIPT[script][gender], profile["rate"], profile["pitch"]


class TTSRequest(Question.__base__):
    text: str
    lang: Optional[str] = None
    voice: Optional[str] = None


@router.post("/tts")
async def text_to_speech(req: TTSRequest, _: dict = Depends(require_user)):
    import io
    import re
    from fastapi.responses import Response
    import edge_tts
    from gtts import gTTS

    clean_text = _normalize_speech_text(req.text)
    if not clean_text:
        raise HTTPException(status_code=400, detail="Text is empty after normalization")

    # Support full-length multi-paragraph responses (up to 25,000 chars)
    if len(clean_text) > 25000:
        clean_text = clean_text[:25000]

    has_khmer = bool(re.search(r"[\u1780-\u17FF]", clean_text))
    base_voice, voice_rate, voice_pitch = _tts_voice(req.voice, clean_text)

    try:
        # 1. Microsoft neural voice for the text's language, with the persona's rate & pitch
        comm = edge_tts.Communicate(clean_text, voice=base_voice, rate=voice_rate, pitch=voice_pitch)
        audio_buffer = bytearray()
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                audio_buffer.extend(chunk["data"])
        
        if audio_buffer:
            return Response(
                content=bytes(audio_buffer),
                media_type="audio/mpeg",
                headers={"Content-Disposition": "inline; filename=speech.mp3"},
            )
    except Exception as e:
        logger.warning("Neural TTS failed with voice=%s: %s, falling back to gTTS", base_voice, e)

    # 2. Fallback to gTTS if Neural service is unreachable
    try:
        fp = io.BytesIO()
        lang_code = "km" if has_khmer else ("zh-CN" if re.search(r"[\u3400-\u4dbf\u4e00-\u9fff]", clean_text) else "en")
        tts = gTTS(text=clean_text, lang=lang_code, slow=False)
        tts.write_to_fp(fp)
        fp.seek(0)
        return Response(
            content=fp.getvalue(),
            media_type="audio/mpeg",
            headers={"Content-Disposition": "inline; filename=speech.mp3"},
        )
    except Exception as e2:
        logger.error("TTS fallback failed: %s", e2)
        raise HTTPException(status_code=500, detail=f"TTS synthesis error: {e2}")
