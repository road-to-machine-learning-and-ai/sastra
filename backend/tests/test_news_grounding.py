"""Collected headlines are available to chat as dated, cited context."""
import asyncio
from datetime import datetime, timezone

from services import news_store
from services.chat_service import ChatService
from services.provider_manager import ProviderManager


def test_news_questions_use_stored_headlines(db, monkeypatch):
    session_maker, _ = db
    monkeypatch.setattr(news_store, "async_session_maker", session_maker)
    published = datetime(2026, 11, 28, 2, 0, tzinfo=timezone.utc)
    story = {
        "title": "Cambodia agriculture program launches",
        "url": "https://example.org/agriculture-program",
        "source": "Example News",
        "region": "Cambodia",
        "sector": "agriculture",
        "published_at": published.isoformat(),
    }
    assert asyncio.run(news_store.save_stories([story, story], published)) == 1
    assert asyncio.run(news_store.save_stories([story], published)) == 0

    service = ChatService()
    async def no_live(*_args, **_kwargs):
        return []
    monkeypatch.setattr("services.chat_service.fetch_feed", no_live)
    context = asyncio.run(service.build_news_context("Latest Cambodia agriculture news"))
    assert story["title"] in context
    assert story["url"] in context
    assert story["published_at"] in context
    assert asyncio.run(service.build_news_context("Explain photosynthesis")) == ""


def test_news_grounding_reaches_provider(db, monkeypatch):
    session_maker, _ = db
    monkeypatch.setattr(news_store, "async_session_maker", session_maker)
    story = {
        "title": "Cambodia startup funding announced",
        "url": "https://example.org/startup",
        "source": "Example News",
        "region": "Cambodia",
        "sector": "startups",
        "published_at": datetime.now(timezone.utc).isoformat(),
    }
    asyncio.run(news_store.save_stories([story], datetime.now(timezone.utc)))
    service = ChatService()
    async def no_live(*_args, **_kwargs):
        return []
    monkeypatch.setattr("services.chat_service.fetch_feed", no_live)
    monkeypatch.setattr(service, "build_grounding_context", lambda _: "")
    seen = []

    class Provider:
        async def ask(self, **kwargs):
            seen.append(kwargs["rag_context"])
            return {"answer": "ok"}

        async def ask_stream(self, **kwargs):
            seen.append(kwargs["rag_context"])
            yield "ok"

    class Factory:
        def get(self, *_args, **_kwargs):
            return Provider()

    service.providers = Factory()
    manager = ProviderManager()
    manager.chat = service
    manager.factory = Factory()

    async def run():
        await service.execute_turn("Latest Cambodia startup news")
        async for _ in service.execute_stream("Latest Cambodia startup news"):
            pass
        await manager.ask("Latest Cambodia startup news")

    asyncio.run(run())
    assert len(seen) == 3
    assert all(story["url"] in context for context in seen)


def test_new_release_question_uses_recent_source(monkeypatch):
    async def fake_feed(_client, region, _sector, query):
        assert region == "World"
        assert "GTA VI release" in query
        return [{
            "title": "Grand Theft Auto VI Now Available",
            "url": "https://example.org/gta-vi-now-available",
            "source": "Rockstar Games",
            "published_at": "2026-11-19T12:00:00+00:00",
        }]

    async def no_stored(_query):
        return []

    monkeypatch.setattr("services.chat_service.fetch_feed", fake_feed)
    monkeypatch.setattr("services.chat_service.search_stories", no_stored)
    context = asyncio.run(ChatService.build_news_context("Please tell me about the new of GTA6 release"))
    assert "Grand Theft Auto VI Now Available" in context
    assert "https://example.org/gta-vi-now-available" in context
    assert "older planned release date" in context
