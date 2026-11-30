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
        assert "GTA 6" in query and "when:14d" in query
        return [
            {
                "title": "GTA 6 trailer breaks records",
                "url": "https://example.org/trailer",
                "source": "Example Games",
                "published_at": "2026-11-20T12:00:00+00:00",
            },
            {
                "title": "Grand Theft Auto VI Now Available",
                "url": "https://example.org/gta-vi-now-available",
                "source": "Example Publisher",
                "published_at": "2026-11-19T12:00:00+00:00",
            },
        ]

    async def no_stored(_query):
        return []

    monkeypatch.setattr("services.chat_service.fetch_feed", fake_feed)
    monkeypatch.setattr("services.chat_service.search_stories", no_stored)
    context = asyncio.run(ChatService.build_news_context("Is GTA 6 out yet?"))
    # The headline that answers "is it out?" leads, even though it is a day older.
    assert context.index("Now Available") < context.index("trailer breaks records")
    assert "https://example.org/gta-vi-now-available" in context
    assert "older planned release date" in context


def test_news_detection_ignores_ordinary_requests():
    is_news = news_store.is_news_query
    for message in (
        "Write a new paragraph about my village",
        "What is new in this document?",
        "Translate today's lesson into English",
        "Explain photosynthesis",
        "សរសេរកថាខណ្ឌថ្មីអំពីភូមិខ្ញុំ",
    ):
        assert not is_news(message), message
    for message in (
        "Latest Cambodia agriculture news",
        "What happened in Phnom Penh today?",
        "Please tell me about the new of GTA6 release",
        "Is the new iPhone out yet?",
        "តើមានព័ត៌មានអ្វីខ្លះថ្ងៃនេះ?",
        "តើថ្ងៃនេះមានរឿងអ្វីកើតឡើង?",
    ):
        assert is_news(message), message
    # With a document attached, only an explicit request for live news counts.
    assert not is_news("Summarize the news in this article", has_documents=True)
    assert not is_news("What is the latest figure in the report?", has_documents=True)
    assert is_news("Compare this report with the latest news", has_documents=True)


def test_khmer_question_finds_khmer_headline(db, monkeypatch):
    session_maker, _ = db
    monkeypatch.setattr(news_store, "async_session_maker", session_maker)
    now = datetime.now(timezone.utc)
    stories = [
        {
            "title": "ក្រុមបាល់ទាត់ជម្រើសជាតិកម្ពុជា ឈ្នះការប្រកួតមិត្តភាព",
            "url": "https://example.org/km-football",
            "source": "Example Khmer",
            "region": "Cambodia",
            "sector": "sports",
            "language": "km",
            "published_at": now.isoformat(),
        },
        {
            "title": "Cambodia rice exports rise",
            "url": "https://example.org/rice",
            "source": "Example News",
            "region": "Cambodia",
            "sector": "agriculture",
            "published_at": now.isoformat(),
        },
    ]
    asyncio.run(news_store.save_stories(stories, now))
    found = asyncio.run(news_store.search_stories("ព័ត៌មានបាល់ទាត់ថ្ងៃនេះ"))
    assert found and found[0]["url"] == "https://example.org/km-football"
    assert found[0]["language"] == "km"
