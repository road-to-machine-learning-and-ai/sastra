"""Chat: news stories and lessons mentioned with "@" in the chat box reach the model."""
import asyncio
import json
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import app as app_module
from models.schemas import ChatRequest, ContextRef
from routes import chat as chat_routes
from services import auth_service, context_refs, learning

STORY_ID = "a" * 64
STORY = SimpleNamespace(
    id=STORY_ID, title="Rice exports rise", source="Khmer Times", url="https://example.com/rice",
    published_at=1_764_460_800.0, article_text="Cambodia exported more milled rice this year.", excerpt="",
)


@pytest.fixture
def stories(monkeypatch):
    async def get_story(key):
        return STORY if key == STORY_ID else None

    monkeypatch.setattr(context_refs.news_store, "get_story", get_story)


def _refs(*items):
    return [ContextRef(kind=k, id=i, attached=a) for k, i, a in items]


def test_mentioned_story_and_lesson_become_context(db, stories):
    asyncio.run(learning.lesson_store.save("english", "articles", "km", "# Articles\n\nUse «a» before a consonant sound."))
    ctx = asyncio.run(context_refs.reference_context(
        _refs(("lesson", "english/articles", False), ("news", STORY_ID, True)), "km",
    ))
    # This message's story first, with its source, date and text; the earlier lesson after it.
    assert ctx.attached_names == ("Rice exports rise",)
    assert ctx.text.startswith("THE USER ATTACHED «Rice exports rise» TO THEIR LATEST MESSAGE")
    assert "### Attached to the user's latest message — News story: Rice exports rise" in ctx.text
    assert "Source: Khmer Times · Published: 2025-11-30 · Link: https://example.com/rice" in ctx.text
    assert "exported more milled rice" in ctx.text
    lesson_at = ctx.text.index("### Mentioned earlier in this conversation — Lesson: ")
    assert ctx.text.index("News story") < lesson_at
    assert "English Language › Grammar essentials › Nouns, articles and pronouns › Articles: a, an and the" in ctx.text
    assert "Use «a» before a consonant sound." in ctx.text


def test_lessons_fall_back_to_another_language_or_the_topic(db, stories):
    asyncio.run(learning.lesson_store.save("business", "swot", "en", "# SWOT\n\nStrengths, weaknesses, opportunities, threats."))
    ctx = asyncio.run(context_refs.reference_context(
        _refs(("lesson", "business/swot", True), ("lesson", "business/five-forces", True)), "km",
    ))
    assert "Strengths, weaknesses" in ctx.text  # the English lesson, for a Khmer reply
    assert "hasn't been written yet" in ctx.text  # five forces: the topic alone
    assert ctx.attached_names == ("ការវិភាគ SWOT", "កម្លាំងទាំងប្រាំរបស់ Porter")


def test_unknown_or_unavailable_items_are_skipped(db, stories):
    ctx = asyncio.run(context_refs.reference_context(
        _refs(("news", "b" * 64, True), ("lesson", "law/contracts", True), ("lesson", "english/no-such-topic", True), ("lesson", "english", True)), "en",
    ))
    assert ctx == context_refs.ReferenceContext()


@pytest.fixture
def client(monkeypatch, db, quiet_telemetry, stories):
    monkeypatch.setattr(auth_service, "JWT_SECRET", "test-secret")
    monkeypatch.setattr(app_module.limiter, "enabled", False)
    seen = []

    async def fake_ask(message, rag_context=None, **_):
        seen.append(rag_context)
        return {"answer": "ok", "model": "fake"}

    monkeypatch.setattr(chat_routes.provider_manager, "ask", fake_ask)
    c = TestClient(app_module.app)
    c.seen = seen
    user = asyncio.run(auth_service.user_repo.create_user("reader@example.com", "Reader", "password123"))
    c.h = {"Authorization": "Bearer " + auth_service.create_access_token({"sub": user["id"], "email": user["email"], "role": "member"})}
    return c


def test_chat_reads_mentioned_items_and_checks_them(client):
    body = {"message": "Summarise this", "context_refs": [{"kind": "news", "id": STORY_ID, "attached": True}]}
    assert client.post("/api/chat", json=body, headers=client.h).status_code == 200
    assert "News story: Rice exports rise" in client.seen[-1]

    bad = [
        [{"kind": "file", "id": "abc"}],  # documents use workspace_file_ids
        [{"kind": "news", "id": "../etc/passwd"}],
        [{"kind": "lesson", "id": "english/articles/extra"}],
        [{"kind": "news", "id": STORY_ID}] * 11,
    ]
    for refs in bad:
        r = client.post("/api/chat", json={"message": "x", "context_refs": refs}, headers=client.h)
        assert r.status_code == 422, refs


def test_chat_stream_reads_mentioned_items(monkeypatch, db, stories):
    from services.telemetry_service import telemetry_service

    seen = {}

    async def fake_stream(message, **kwargs):
        seen.update(kwargs)
        yield "Hello"

    async def nothing(*_args, **_kwargs):
        return []

    monkeypatch.setattr(chat_routes.provider_manager, "ask_stream", fake_stream)
    monkeypatch.setattr(chat_routes.user_chat_store, "session_history", nothing)
    monkeypatch.setattr(chat_routes.user_chat_store, "record_turn", nothing)
    monkeypatch.setattr(telemetry_service, "record_activity", lambda **_kwargs: None)
    user = {"id": "u1", "email": "stream@example.com", "role": "member"}

    async def frames(body):
        response = await chat_routes.chat_stream(ChatRequest(**body), user)
        chunks = [chunk async for chunk in response.body_iterator]
        return [json.loads(line[6:]) for line in "".join(chunks).splitlines() if line.startswith("data: ")]

    out = asyncio.run(frames({"message": "What happened?", "context_refs": [{"kind": "news", "id": STORY_ID, "attached": True}]}))
    assert [f["stage"] for f in out if "stage" in f] == ["preparing", "reading_document", "analyzing_document"]
    assert "Rice exports rise" in seen["rag_context"]
    assert seen["attachment_note"] == "[Attached to this message: «Rice exports rise»]"
