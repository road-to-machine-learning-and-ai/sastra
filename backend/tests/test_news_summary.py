"""News feeds, article reading and AI summaries written from the article."""
import asyncio
import json
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

import app as app_module
from services import auth_service, news_feed, news_store, news_summary
from services.chat_service import chat_service

KHMER_FEED = ("""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Example Khmer</title>
<item>
  <title><![CDATA[ក្រសួង{zw}កសិកម្ម{zw}ជំរុញ{zw}ការ{zw}នាំចេញ{zw}ស្រូវ]]></title>
  <link>https://km.example.org/rice-export</link>
  <pubDate>Sun, 29 Nov 2026 07:44:28 +0000</pubDate>
  <description><![CDATA[<p>ក្រសួងកសិកម្ម រុក្ខាប្រមាញ់ និងនេសាទ បានជំរុញការនាំចេញស្រូវ…</p><p>The post ក្រសួង appeared first on Example Khmer.</p>]]></description>
</item>
<item>
  <title>Not dated</title>
  <link>https://km.example.org/undated</link>
</item>
<item>
  <title>Insecure link</title>
  <link>http://km.example.org/insecure</link>
  <pubDate>Sun, 29 Nov 2026 07:44:28 +0000</pubDate>
</item>
</channel></rss>""").format(zw="\u200b").encode()

GOOGLE_FEED = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<item>
  <title>Cambodia opens new port - Khmer Times</title>
  <link>https://news.google.com/rss/articles/CBMiabc?oc=5</link>
  <pubDate>Sun, 29 Nov 2026 06:00:00 GMT</pubDate>
  <source url="https://www.khmertimeskh.com">Khmer Times</source>
  <description>&lt;a href="https://news.google.com/x"&gt;Cambodia opens new port&lt;/a&gt;</description>
</item>
<item>
  <title>Unrelated story - Some Paper</title>
  <link>https://news.google.com/rss/articles/CBMidef?oc=5</link>
  <pubDate>Sun, 29 Nov 2026 06:00:00 GMT</pubDate>
  <source url="https://paper.example">Some Paper</source>
</item>
</channel></rss>""".encode()

ARTICLE_HTML = """<html><head><script>var x = 1;</script><title>Port</title></head><body>
<nav><p>Home | World | Business | Sports | Opinion | Subscribe to our newsletter today</p></nav>
<article>
  <h1>Cambodia opens new port</h1>
  <p>Cambodia opened a new deep-sea port in Kampot province on Saturday, the transport ministry said.</p>
  <p>The port can handle ships of up to 50,000 tonnes and is expected to cut shipping costs for exporters.</p>
  <p>Officials said the project cost 1.5 billion US dollars and created 3,000 jobs during construction.</p>
  <p>Short.</p>
</article>
<footer><p>Copyright Example Media Group. All rights reserved. Contact us for advertising.</p></footer>
</body></html>""".encode()


def test_publisher_feed_parses_khmer_stories():
    stories = news_feed.parse_feed(KHMER_FEED, "Cambodia", "", source_name="Example Khmer", site_url="https://km.example.org")
    assert len(stories) == 1  # undated and http:// items are skipped
    story = stories[0]
    assert story["title"] == "ក្រសួងកសិកម្មជំរុញការនាំចេញស្រូវ"  # zero-width spaces removed
    assert story["language"] == "km"
    assert story["sector"] in ("agriculture", "business")
    assert story["source"] == "Example Khmer"
    assert story["source_url"] == "https://km.example.org"
    assert story["excerpt"].startswith("ក្រសួងកសិកម្ម") and "appeared first" not in story["excerpt"]


def test_google_feed_keeps_publisher_site_and_strips_suffix():
    stories = news_feed.parse_feed(GOOGLE_FEED, "Cambodia", "general")
    assert [s["title"] for s in stories] == ["Cambodia opens new port"]  # the unrelated story is filtered out
    assert stories[0]["source_url"] == "https://www.khmertimeskh.com"
    assert stories[0]["language"] == "en"
    assert stories[0]["excerpt"] == ""


def test_collect_stories_keeps_khmer_news(monkeypatch):
    async def google(_client, region, sector, _query):
        return news_feed.parse_feed(GOOGLE_FEED, region, sector) if region == "Cambodia" else []

    async def publisher(_client, _url, name, region):
        return news_feed.parse_feed(KHMER_FEED, region, "", source_name=name) if region == "Cambodia" else []

    monkeypatch.setattr(news_feed, "MAX_STORY_AGE", timedelta(days=36500))  # the fixtures have fixed dates
    monkeypatch.setattr(news_feed, "fetch_feed", google)
    monkeypatch.setattr(news_feed, "fetch_publisher_feed", publisher)
    stories = asyncio.run(news_feed.collect_stories())
    assert {s["language"] for s in stories} == {"en", "km"}


def test_article_text_extraction_skips_menus_and_footers():
    text = news_summary.extract_article_text(ARTICLE_HTML)
    assert "deep-sea port in Kampot" in text and "1.5 billion" in text
    assert "Subscribe" not in text and "Copyright" not in text and "var x" not in text


def test_google_links_are_looked_up_on_the_publisher_site(monkeypatch):
    seen = {}

    def hits(title, domain):
        seen["domain"] = domain
        return [
            {"title": "Cambodia opens new port", "url": "https://evil.example/cambodia-opens-new-port"},
            {"title": "Cambodia opens new port in Kampot", "url": "https://www.khmertimeskh.com/123/port"},
        ]

    monkeypatch.setattr(news_summary, "_search_hits", hits)
    url = news_summary.find_article_url(
        "https://news.google.com/rss/articles/CBMiabc", "Cambodia opens new port", "https://www.khmertimeskh.com"
    )
    assert seen["domain"] == "khmertimeskh.com"
    assert url == "https://www.khmertimeskh.com/123/port"
    # Direct publisher links are used as they are.
    assert news_summary.find_article_url("https://km.example.org/a", "x", "") == "https://km.example.org/a"


@pytest.fixture
def news_client(monkeypatch, db, quiet_telemetry):
    session_maker, _ = db
    monkeypatch.setattr(auth_service, "JWT_SECRET", "test-secret")
    monkeypatch.setattr(app_module.limiter, "enabled", False)
    monkeypatch.setattr(news_store, "async_session_maker", session_maker)
    monkeypatch.setattr(news_summary, "async_session_maker", session_maker)
    user = asyncio.run(auth_service.user_repo.create_user("reader@example.com", "reader", "password123"))
    token = auth_service.create_access_token({"sub": user["id"], "email": user["email"], "role": "member"})
    return TestClient(app_module.app), {"Authorization": f"Bearer {token}"}


def _save(story: dict) -> str:
    asyncio.run(news_store.save_stories([story], datetime.now(timezone.utc)))
    return news_store.story_id(story)


STORY = {
    "title": "Cambodia opens new port",
    "url": "https://news.google.com/rss/articles/CBMiabc",
    "source": "Khmer Times",
    "source_url": "https://www.khmertimeskh.com",
    "region": "Cambodia",
    "sector": "business",
    "published_at": "2026-11-29T06:00:00+00:00",
}


def test_summary_is_written_from_the_article_and_cached(news_client, monkeypatch):
    client, h = news_client
    key = _save(STORY)
    prompts = []
    article = news_summary.extract_article_text(ARTICLE_HTML)

    def read(url, title, source_url):
        assert url == STORY["url"] and source_url == STORY["source_url"]
        return {"text": article, "article_url": "https://www.khmertimeskh.com/123/port", "image_url": "https://www.khmertimeskh.com/port.jpg"}

    async def generate(prompt, language):
        prompts.append((prompt, language))
        return json.dumps({
            "headline": "កម្ពុជាបើកកំពង់ផែថ្មី",
            "gist": "កម្ពុជាបានបើកកំពង់ផែទឹកជ្រៅថ្មីមួយនៅខេត្តកំពត។",
            "points": [
                {"text": "កំពង់ផែអាចទទួលកប៉ាល់រហូតដល់ ៥០,០០០ តោន។", "quote": "The port can handle ships of up to 50,000 tonnes"},
                {"text": "គម្រោងនេះចំណាយ ១,៥ ពាន់លានដុល្លារ។", "quote": "Officials said the project cost 1.5 billion US dollars"},
            ],
        }, ensure_ascii=False)

    monkeypatch.setattr(news_summary, "read_story", read)
    monkeypatch.setattr(news_summary, "_generate", generate)

    r = client.get(f"/api/news/stories/{key}/summary?language=km", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["basis"] == "article" and body["checked"] is True and body["dropped"] == 0
    assert body["article_url"] == "https://www.khmertimeskh.com/123/port"
    assert body["image_url"] == "https://www.khmertimeskh.com/port.jpg"
    assert body["headline"] == "កម្ពុជាបើកកំពង់ផែថ្មី" and body["source_language"] == "en"
    assert [p["quote"] for p in body["points"]][0].startswith("The port can handle")
    assert body["summary"].startswith("កម្ពុជាបានបើក") and "- កំពង់ផែ" in body["summary"]
    prompt, language = prompts[0]
    assert language == "km" and "Khmer" in prompt and "1.5 billion" in prompt
    assert "Never name a child" in prompt and "never add why it matters" in prompt
    # Opening the story again reuses the stored summary.
    again = client.get(f"/api/news/stories/{key}/summary?language=km", headers=h).json()
    assert again["points"] == body["points"] and again["gist"] == body["gist"]
    assert len(prompts) == 1
    # Another language is its own summary.
    client.get(f"/api/news/stories/{key}/summary?language=en", headers=h)
    assert len(prompts) == 2 and prompts[1][1] == "en"


def test_points_whose_quote_is_not_in_the_article_are_dropped(news_client, monkeypatch):
    client, h = news_client
    key = _save(STORY)
    article = news_summary.extract_article_text(ARTICLE_HTML)
    monkeypatch.setattr(news_summary, "read_story", lambda *a: {"text": article, "article_url": STORY["url"], "image_url": ""})

    async def generate(prompt, language):
        return json.dumps({
            "headline": "Cambodia opens new port",
            "gist": "Cambodia opened a new port.",
            "points": [
                {"text": "It can take big ships.", "quote": "The port can handle ships of up to 50,000 tonnes"},
                {"text": "It will double exports.", "quote": "The port will double exports within a year"},  # not in the article
            ],
        })

    monkeypatch.setattr(news_summary, "_generate", generate)
    body = client.get(f"/api/news/stories/{key}/summary?language=en", headers=h).json()
    assert [p["text"] for p in body["points"]] == ["It can take big ships."]
    assert body["dropped"] == 1 and body["checked"] is False


def test_quote_check_ignores_spacing_and_khmer_character_order():
    article = "ក្រសួង\u200bកសិកម្ម បាន\u200bជំរុញ ការនាំចេញ\u200bស្រូវ ទៅ“អឺរ៉ុប”។"
    assert news_summary.quote_in_source("ក្រសួងកសិកម្មបានជំរុញការនាំចេញស្រូវ", article)
    assert news_summary.quote_in_source('ទៅ"អឺរ៉ុប"', article + " បន្ថែមទៀត")
    assert not news_summary.quote_in_source("ក្រសួងសុខាភិបាលបានប្រកាស", article)
    assert not news_summary.quote_in_source("short", article)  # too short to prove anything


def test_article_photo_is_taken_from_the_page():
    page = b'<html><head><meta property="og:image" content="/img/port.jpg"></head><body><article>' + b"<p>" + b"Port news text that is long enough to count as a paragraph. " * 10 + b"</p></article></body></html>"
    text, image = news_summary.extract_article(page, "https://news.example.org/a/b")
    assert image == "https://news.example.org/img/port.jpg" and "Port news" in text
    _, image = news_summary.extract_article(page.replace(b"/img/port.jpg", b"http://insecure.example/p.jpg"))
    assert image == ""


def test_old_plain_text_summaries_are_regenerated(news_client, monkeypatch):
    client, h = news_client
    key = _save(STORY)
    from database.models import NewsSummaryDB

    async def store_old():
        async with news_summary.async_session_maker() as session:
            session.add(NewsSummaryDB(story_id=key, language="en", summary="An old summary.", basis="article", article_url="", created_at=1.0))
            await session.commit()

    asyncio.run(store_old())
    article = news_summary.extract_article_text(ARTICLE_HTML)
    monkeypatch.setattr(news_summary, "read_story", lambda *a: {"text": article, "article_url": STORY["url"], "image_url": ""})

    async def generate(prompt, language):
        return "Not JSON at all, just a sentence."  # e.g. a local model ignoring the format

    monkeypatch.setattr(news_summary, "_generate", generate)
    body = client.get(f"/api/news/stories/{key}/summary?language=en", headers=h).json()
    assert body["gist"] == "Not JSON at all, just a sentence." and body["basis"] == "article"
    assert body["points"] == [] and body["checked"] is False


def test_summary_falls_back_to_excerpt_then_headline(news_client, monkeypatch):
    client, h = news_client
    with_excerpt = {**STORY, "url": "https://km.example.org/a", "excerpt": "ក្រសួងកសិកម្ម បានជំរុញការនាំចេញស្រូវ ទៅកាន់ទីផ្សារអឺរ៉ុប និងចិន ក្នុងឆ្នាំនេះ ដើម្បីបង្កើនប្រាក់ចំណូលកសិករ។"}
    headline_only = {**STORY, "title": "Cambodia and Laos sign a power deal", "url": "https://news.google.com/rss/articles/other"}
    prompts = []

    async def generate(prompt, language):
        prompts.append(prompt)
        return json.dumps({"headline": "h", "gist": "summary", "points": [{"text": "Rice exports to Europe and China", "quote": "ទៅកាន់ទីផ្សារអឺរ៉ុប និងចិន"}]}, ensure_ascii=False)

    monkeypatch.setattr(news_summary, "read_story", lambda *a: {"text": "", "article_url": "", "image_url": ""})
    monkeypatch.setattr(news_summary, "_generate", generate)

    r = client.get(f"/api/news/stories/{_save(with_excerpt)}/summary?language=en", headers=h)
    assert r.json()["basis"] == "excerpt" and r.json()["article_url"] == "https://km.example.org/a"
    assert r.json()["checked"] is True and r.json()["source_language"] == "km"
    assert "excerpt" in prompts[-1] and "ទីផ្សារអឺរ៉ុប" in prompts[-1]

    # Only the headline: no summary. A reader of another language still gets it translated.
    calls = len(prompts)
    headline_key = _save(headline_only)
    r = client.get(f"/api/news/stories/{headline_key}/summary?language=en", headers=h)
    assert r.json()["basis"] == "headline" and r.json()["article_url"] == ""
    assert r.json()["gist"] == "" and r.json()["points"] == [] and r.json()["summary"] == ""
    assert len(prompts) == calls  # nothing to summarize or translate: the AI isn't asked

    async def translate(prompt, language):
        prompts.append(prompt)
        return json.dumps({"headline": "កម្ពុជា និងឡាវ ចុះកិច្ចព្រមព្រៀងថាមពល", "gist": "", "points": [{"text": "x", "quote": "made up quote here"}]}, ensure_ascii=False)

    monkeypatch.setattr(news_summary, "_generate", translate)
    r = client.get(f"/api/news/stories/{headline_key}/summary?language=km", headers=h).json()
    assert r["basis"] == "headline" and r["headline"] == "កម្ពុជា និងឡាវ ចុះកិច្ចព្រមព្រៀងថាមពល"
    assert r["gist"] == "" and r["points"] == []  # no article text: no points, whatever the model returned
    assert "Only the headline" in prompts[-1]


def test_other_outlets_reporting_the_same_story(news_client):
    from datetime import timedelta

    base = datetime(2026, 11, 29, 6, tzinfo=timezone.utc)
    stories = [
        {**STORY, "title": "Cambodia opens new deep-sea port in Kampot province", "url": "https://a.example/1", "source": "Paper A", "published_at": base.isoformat()},
        {**STORY, "title": "New deep-sea port opens in Kampot province, Cambodia", "url": "https://b.example/1", "source": "Paper B", "published_at": (base + timedelta(hours=5)).isoformat()},
        {**STORY, "title": "Kampot deep-sea port opens: officials", "url": "https://a.example/2", "source": "Paper A", "published_at": base.isoformat()},  # same outlet
        {**STORY, "title": "Rice prices fall in Battambang markets", "url": "https://c.example/1", "source": "Paper C", "published_at": base.isoformat()},
        {**STORY, "title": "Cambodia opens new deep-sea port in Kampot province again", "url": "https://d.example/1", "source": "Paper D", "published_at": (base + timedelta(days=10)).isoformat()},  # too late
    ]
    for story in stories:
        _save(story)
    related = asyncio.run(news_store.related_stories(news_store.story_id(stories[0])))
    assert [r["source"] for r in related] == ["Paper B"]


def test_summary_endpoint_checks_login_language_and_story(news_client):
    client, h = news_client
    key = "a" * 64
    assert client.get(f"/api/news/stories/{key}/summary").status_code == 401
    assert client.get(f"/api/news/stories/{key}/summary?language=xx", headers=h).status_code == 422
    assert client.get(f"/api/news/stories/{key}/summary", headers=h).status_code == 404
    assert client.get("/api/news/stories/../summary", headers=h).status_code == 404


def test_briefing_saves_a_live_collection(news_client, monkeypatch):
    client, h = news_client
    calls = []

    async def collect():
        calls.append(1)
        return [{**STORY, "language": "en"}, {**STORY, "title": "ខ្មែរ", "url": "https://km.example.org/b", "language": "km"}]

    monkeypatch.setattr("routes.news.collect_stories", collect)
    first = client.get("/api/news/briefing", headers=h).json()
    second = client.get("/api/news/briefing", headers=h).json()
    assert len(calls) == 1  # the second visitor reads the saved stories
    assert {s["language"] for s in second["stories"]} == {"en", "km"}
    assert all(len(s["id"]) == 64 for s in first["stories"])


class _Recorder:
    def __init__(self):
        self.calls = []

    async def ask_stream(self, **kwargs):
        self.calls.append(kwargs)
        yield "ok"


def test_document_questions_skip_web_search_unless_asked(monkeypatch):
    provider = _Recorder()
    monkeypatch.setattr(chat_service.providers, "get", lambda *a, **k: provider)
    searched = []
    monkeypatch.setattr(chat_service, "build_grounding_context", lambda message: searched.append(message) or "WEB RESULTS")

    async def no_news(message, **_):
        return ""

    monkeypatch.setattr(chat_service, "build_news_context", no_news)

    def run(message, rag_context=None):
        async def go():
            return "".join([c async for c in chat_service.execute_stream(message=message, rag_context=rag_context)])
        return asyncio.run(go())

    run("What does section 2 say?", rag_context="DOCUMENT TEXT")
    assert searched == [] and "WEB RESULTS" not in provider.calls[-1]["rag_context"]
    run("Search the web for newer figures than this document", rag_context="DOCUMENT TEXT")
    assert len(searched) == 1 and "WEB RESULTS" in provider.calls[-1]["rag_context"]
    run("Who founded Angkor Wat?")
    assert len(searched) == 2


def test_children_and_victims_are_not_named(news_client, monkeypatch):
    client, h = news_client
    article = "កូនស្រីរបស់លោកស្រីឈ្មោះ ប្រាក់ កញ្ចនា អាយុ១៥ឆ្នាំ ត្រូវបានសិស្សរួមថ្នាក់វាយដំ។ " * 5
    key = _save({**STORY, "url": "https://km.example.org/school"})
    monkeypatch.setattr(news_summary, "read_story", lambda *a: {"text": article, "article_url": "https://km.example.org/school", "image_url": ""})

    async def generate(prompt, language):
        return json.dumps({
            "headline": "Guardian of injured student asks school to act",
            "gist": "Prak Kanjana, 15, was beaten by classmates.",
            "points": [{"text": "Prak Kanjana was beaten.", "quote": "ឈ្មោះ ប្រាក់ កញ្ចនា អាយុ១៥ឆ្នាំ ត្រូវបានសិស្សរួមថ្នាក់វាយដំ"}],
            "protected_names": ["ប្រាក់ កញ្ចនា", "Prak Kanjana", "Prak"],
        }, ensure_ascii=False)

    monkeypatch.setattr(news_summary, "_generate", generate)
    body = client.get(f"/api/news/stories/{key}/summary?language=en", headers=h).json()
    shown = json.dumps(body, ensure_ascii=False)
    assert "Kanjana" not in shown and "កញ្ចនា" not in shown
    assert body["gist"] == "[…], 15, was beaten by classmates."
    assert body["points"][0]["quote"].startswith("ឈ្មោះ […] អាយុ")  # the quote was checked, then the name hidden
    assert body["checked"] is True
    # The article's opening hides them too, and the names themselves are never sent.
    assert body["opening"].startswith("កូនស្រីរបស់លោកស្រីឈ្មោះ […] អាយុ១៥ឆ្នាំ")
    assert "protected_names" not in body


def test_headline_translation_must_be_in_the_readers_language():
    assert news_summary.translated_headline("School violence: guardian asks for action", "អាណាព្យាបាល…", "en") == "School violence: guardian asks for action"
    assert news_summary.translated_headline("អាណាព្យាបាលសិស្ស", "អាណាព្យាបាលសិស្ស", "en") == ""  # copied, not translated
    assert news_summary.translated_headline("អាណាព្យាបាលសិស្សស្នើ", "Guardian asks school", "en") == ""  # wrong language
    assert news_summary.translated_headline("កម្ពុជាបើកកំពង់ផែ", "Cambodia opens port", "km") == "កម្ពុជាបើកកំពង់ផែ"


# ---------------------------------------------------------------- full text from feeds, prepared ahead

FULL_TEXT_FEED = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/"><channel>
<item>
  <title>Cambodia opens new port</title>
  <link>https://www.phnompenhpost.com/business/port</link>
  <pubDate>Sun, 29 Nov 2026 07:00:00 GMT</pubDate>
  <description>Cambodia opened a new deep-sea port…</description>
  <content:encoded><![CDATA[<figure><img src="https://www.phnompenhpost.com/port.jpg"><figcaption>The port</figcaption></figure>
    <p>Cambodia opened a new deep-sea port in Kampot province on Saturday, the transport ministry said.</p>
    <p>The port can handle ships of up to 50,000 tonnes and is expected to cut shipping costs for exporters.</p>
    <script>track()</script>
    <p>Officials said the project cost 1.5 billion US dollars and created 3,000 jobs during construction.</p>
    <p>The first container ship is due to dock at the port next month, according to the operator.</p>
    <p>The post Cambodia opens new port appeared first on Phnom Penh Post.</p>]]></content:encoded>
</item>
<item>
  <title>A teaser only</title>
  <link>https://www.phnompenhpost.com/teaser</link>
  <pubDate>Sun, 29 Nov 2026 07:00:00 GMT</pubDate>
  <media:thumbnail url="https://www.phnompenhpost.com/teaser.jpg"/>
  <content:encoded><![CDATA[<p>Read more on our site.</p>]]></content:encoded>
</item>
</channel></rss>""".encode()


def test_publisher_feeds_full_text_and_photo_are_kept():
    port, teaser = news_feed.parse_feed(FULL_TEXT_FEED, "Cambodia", "", source_name="Phnom Penh Post")
    assert port["article_text"].startswith("Cambodia opened a new deep-sea port")
    assert "50,000 tonnes" in port["article_text"] and "\n\n" in port["article_text"]
    assert "track()" not in port["article_text"] and "appeared first" not in port["article_text"]
    assert "The port\n" not in port["article_text"]  # photo captions aren't article text
    assert port["image_url"] == "https://www.phnompenhpost.com/port.jpg"
    assert teaser["article_text"] == "" and teaser["image_url"] == "https://www.phnompenhpost.com/teaser.jpg"
    # Google News items never carry article text.
    assert news_feed.parse_feed(GOOGLE_FEED, "Cambodia", "general")[0]["article_text"] == ""


def test_collect_prefers_the_publishers_own_link_and_readable_stories(monkeypatch):
    google_copy = GOOGLE_FEED.replace(b"<pubDate>Sun, 29 Nov 2026 06:00:00 GMT", b"<pubDate>Sun, 29 Nov 2026 08:00:00 GMT")

    async def google(_client, region, sector, _query):
        return news_feed.parse_feed(google_copy, region, sector) if region == "Cambodia" else []

    async def publisher(_client, _url, name, region):
        return news_feed.parse_feed(FULL_TEXT_FEED, region, "", source_name=name) if region == "Cambodia" else []

    monkeypatch.setattr(news_feed, "MAX_STORY_AGE", timedelta(days=36500))
    monkeypatch.setattr(news_feed, "fetch_feed", google)
    monkeypatch.setattr(news_feed, "fetch_publisher_feed", publisher)
    stories = asyncio.run(news_feed.collect_stories())
    port = [s for s in stories if s["title"] == "Cambodia opens new port"]
    assert len(port) == 1 and port[0]["url"] == "https://www.phnompenhpost.com/business/port"
    assert port[0]["article_text"]


def test_old_stories_in_publisher_feeds_are_skipped(monkeypatch):
    async def google(*_):
        return []

    async def publisher(_client, _url, name, region):
        return news_feed.parse_feed(FULL_TEXT_FEED, region, "", source_name=name) if region == "Cambodia" else []

    monkeypatch.setattr(news_feed, "fetch_feed", google)
    monkeypatch.setattr(news_feed, "fetch_publisher_feed", publisher)
    monkeypatch.setattr(news_feed, "MAX_STORY_AGE", timedelta(days=1))
    real_datetime = news_feed.datetime

    class Later(real_datetime):
        @classmethod
        def now(cls, tz=None):
            return real_datetime(2026, 12, 5, tzinfo=tz)

    monkeypatch.setattr(news_feed, "datetime", Later)
    assert asyncio.run(news_feed.collect_stories()) == []


def test_a_headline_is_stored_once_and_gets_the_publishers_text(news_client):
    google = {**STORY, "language": "en"}
    direct = {**STORY, "url": "https://www.khmertimeskh.com/123/port", "article_text": "Full article text. " * 30, "image_url": "https://www.khmertimeskh.com/p.jpg"}
    assert asyncio.run(news_store.save_stories([google], datetime.now(timezone.utc))) == 1
    # The publisher's own copy arrives later: the stored story gets its link and text.
    assert asyncio.run(news_store.save_stories([direct], datetime.now(timezone.utc))) == 0
    row = asyncio.run(news_store.get_story(news_store.story_id(google)))
    assert row.article_url == direct["url"] and row.article_text.startswith("Full article text")
    assert row.image_url == direct["image_url"]
    # And a Google copy of a story already stored from the publisher isn't added either.
    other = {**STORY, "title": "Rice exports rise", "url": "https://km.example.org/rice", "article_text": "x" * 400}
    asyncio.run(news_store.save_stories([other], datetime.now(timezone.utc)))
    again = {**other, "url": "https://news.google.com/rss/articles/rice"}
    assert asyncio.run(news_store.save_stories([again], datetime.now(timezone.utc))) == 0
    assert asyncio.run(news_store.get_story(news_store.story_id(again))) is None


def test_briefing_takes_readable_stories_first(news_client):
    now = datetime.now(timezone.utc)
    newest_google = [
        {**STORY, "title": f"Google headline {i}", "url": f"https://news.google.com/rss/articles/{i}", "language": "en",
         "published_at": (now - timedelta(minutes=i)).isoformat()}
        for i in range(3)
    ]
    older_direct = [
        {**STORY, "title": f"Direct story {i}", "url": f"https://www.phnompenhpost.com/{i}", "language": "en",
         "article_text": "Text. " * 80, "published_at": (now - timedelta(hours=5, minutes=i)).isoformat()}
        for i in range(2)
    ]
    asyncio.run(news_store.save_stories(newest_google + older_direct, now))
    stories, _ = asyncio.run(news_store.latest_stories(limit_per_group=3))
    titles = [s["title"] for s in stories]
    assert set(titles) == {"Direct story 0", "Direct story 1", "Google headline 0"}
    assert titles[0] == "Google headline 0"  # still newest first
    assert {s["title"]: s["readable"] for s in stories} == {"Google headline 0": False, "Direct story 0": True, "Direct story 1": True}


def test_stored_article_text_is_summarized_without_fetching(news_client, monkeypatch):
    client, h = news_client
    article = news_summary.extract_article_text(ARTICLE_HTML)
    key = _save({**STORY, "url": "https://www.phnompenhpost.com/port", "article_text": article, "image_url": "https://www.phnompenhpost.com/port.jpg"})

    def no_fetch(*_):
        raise AssertionError("the stored article should be used")

    async def generate(prompt, language):
        assert "50,000 tonnes" in prompt and "3 to 6 key facts" in prompt
        return json.dumps({"headline": "", "gist": "Cambodia opened a port.", "points": [
            {"text": "It takes big ships.", "quote": "The port can handle ships of up to 50,000 tonnes"}]})

    monkeypatch.setattr(news_summary, "read_story", no_fetch)
    monkeypatch.setattr(news_summary, "_generate", generate)
    body = client.get(f"/api/news/stories/{key}/summary?language=en", headers=h).json()
    assert body["basis"] == "article" and body["checked"] is True
    assert body["article_url"] == "https://www.phnompenhpost.com/port"
    assert body["image_url"] == "https://www.phnompenhpost.com/port.jpg"


def test_an_article_read_for_one_reader_is_kept_for_the_next_language(news_client, monkeypatch):
    client, h = news_client
    key = _save(STORY)
    article = news_summary.extract_article_text(ARTICLE_HTML)
    reads = []

    def read(*args):
        reads.append(args)
        return {"text": article, "article_url": "https://www.khmertimeskh.com/123/port", "image_url": ""}

    async def generate(prompt, language):
        return json.dumps({"headline": "", "gist": "A port opened.", "points": []})

    monkeypatch.setattr(news_summary, "read_story", read)
    monkeypatch.setattr(news_summary, "_generate", generate)
    client.get(f"/api/news/stories/{key}/summary?language=en", headers=h)
    body = client.get(f"/api/news/stories/{key}/summary?language=fr", headers=h).json()
    assert len(reads) == 1  # the web search and fetch happen once
    assert body["article_url"] == "https://www.khmertimeskh.com/123/port"


def test_collector_reads_articles_and_writes_summaries_ahead(news_client, monkeypatch):
    now = datetime.now(timezone.utc)
    article = news_summary.extract_article_text(ARTICLE_HTML)
    in_feed = {**STORY, "title": "Full text in the feed", "url": "https://postkhmer.com/1", "article_text": article,
               "image_url": "https://postkhmer.com/1.jpg", "published_at": now.isoformat()}
    no_photo = {**STORY, "title": "Full text but no photo in the feed", "url": "https://postkhmer.com/6", "article_text": article,
                "published_at": now.isoformat()}
    to_read = {**STORY, "title": "Direct link to read", "url": "https://www.phnompenhpost.com/2", "published_at": now.isoformat()}
    broken = {**STORY, "title": "Page that can't be read", "url": "https://www.phnompenhpost.com/3", "published_at": now.isoformat()}
    google = {**STORY, "title": "Google redirect", "url": "https://news.google.com/rss/articles/4", "published_at": now.isoformat()}
    old = {**STORY, "title": "Last week's story", "url": "https://postkhmer.com/5", "article_text": article,
           "published_at": (now - timedelta(days=7)).isoformat()}
    asyncio.run(news_store.save_stories([in_feed, no_photo, to_read, broken, google, old], now))
    fetched, written = [], []

    def fetch(url):
        fetched.append(url)
        if url.endswith("/6"):
            return {"text": "The page's own version of the text. " * 20, "image_url": "https://postkhmer.com/6.jpg", "videos": []}
        if url.endswith("/2"):
            return {"text": article, "image_url": "https://www.phnompenhpost.com/2.jpg",
                    "videos": ["https://www.youtube-nocookie.com/embed/8-_48Vjn1Xg"]}
        return {"text": "", "image_url": "", "videos": []}

    async def generate(prompt, language):
        written.append(language)
        return json.dumps({"headline": "", "gist": "A port opened.", "points": []})

    monkeypatch.setattr(news_summary, "fetch_article", fetch)
    monkeypatch.setattr(news_summary, "read_story", lambda *a: (_ for _ in ()).throw(AssertionError("no web search ahead of time")))
    monkeypatch.setattr(news_summary, "_generate", generate)

    counts = asyncio.run(news_summary.prepare_recent(["km", "en", "xx"]))
    # Not stories with the feed's text and photo, Google redirects or old stories.
    assert sorted(fetched) == sorted([to_read["url"], broken["url"], no_photo["url"]])
    assert counts == {"read": 2, "unreadable": 1, "summarized": 6, "failed": 0}
    assert sorted(written) == ["en", "en", "en", "km", "km", "km"]  # the three stories with text, in each language
    photo_only = asyncio.run(news_store.get_story(news_store.story_id(no_photo)))
    assert photo_only.image_url == "https://postkhmer.com/6.jpg" and photo_only.article_text == article  # feed text kept
    row = asyncio.run(news_store.get_story(news_store.story_id(to_read)))
    assert row.article_text == article and row.image_url == "https://www.phnompenhpost.com/2.jpg" and row.fetched_at
    assert asyncio.run(news_store.get_story(news_store.story_id(broken))).fetched_at  # not tried again every hour

    # The next run has nothing left to do.
    assert asyncio.run(news_summary.prepare_recent(["km"])) == {"read": 0, "unreadable": 0, "summarized": 0, "failed": 0}
    # Stored summaries are what readers get.
    client, h = news_client
    body = client.get(f"/api/news/stories/{news_store.story_id(to_read)}/summary?language=km", headers=h).json()
    assert body["gist"] == "A port opened." and len(written) == 6  # nothing new was written
    assert body["videos"] == ["https://www.youtube-nocookie.com/embed/8-_48Vjn1Xg"]  # found while reading the page
    briefing = {s["title"]: s["has_video"] for s in client.get("/api/news/briefing", headers=h).json()["stories"]}
    assert briefing["Direct link to read"] is True and briefing["Full text in the feed"] is False
    photos = {s["title"]: s["image_url"] for s in client.get("/api/news/briefing", headers=h).json()["stories"]}
    assert photos["Full text in the feed"] == "https://postkhmer.com/1.jpg" and photos["Google redirect"] == ""

    # Old article text is dropped; the summaries stay.
    asyncio.run(news_summary.forget_old_articles(days=3))
    assert asyncio.run(news_store.get_story(news_store.story_id(old))).article_text == ""
    assert asyncio.run(news_store.get_story(news_store.story_id(in_feed))).article_text == article


def test_archive_leaves_out_article_text():
    import news_collector

    body, manifest = news_collector.build_archive([{**STORY, "language": "en", "article_text": "Full text"}], datetime.now(timezone.utc))
    record = json.loads(body.decode().splitlines()[0])
    assert "article_text" not in record and record["title"] == STORY["title"]


def test_only_the_articles_opening_is_shown():
    para = "Cambodia opened a new deep-sea port in Kampot province on Saturday, the transport ministry said. "
    article = "\n\n".join([para * 2, para * 2, "A third paragraph that is never shown."])
    opening = news_summary.article_opening(article)
    assert opening.count("\n\n") == 1 and "third paragraph" not in opening  # two paragraphs at most
    assert len(opening) <= news_summary.OPENING_CHARS
    long_khmer = "ក្រសួងកសិកម្មបានជំរុញការនាំចេញស្រូវ។ " * 40
    cut = news_summary.article_opening(long_khmer)
    assert len(cut) <= news_summary.OPENING_CHARS and cut.endswith("។")  # ends at a sentence
    assert news_summary.article_opening("") == ""


def test_summary_response_carries_the_opening_and_cards_a_short_description(news_client, monkeypatch):
    client, h = news_client
    article = news_summary.extract_article_text(ARTICLE_HTML)
    key = _save({**STORY, "url": "https://www.phnompenhpost.com/port", "article_text": article,
                 "excerpt": "Cambodia opened a new deep-sea port in Kampot. " * 10})

    async def generate(prompt, language):
        return json.dumps({"headline": "", "gist": "A port opened.", "points": []})

    monkeypatch.setattr(news_summary, "_generate", generate)
    body = client.get(f"/api/news/stories/{key}/summary?language=en", headers=h).json()
    assert body["opening"].startswith("Cambodia opened a new deep-sea port in Kampot province")
    assert "50,000 tonnes" in body["opening"] and "1.5 billion" not in body["opening"]  # two paragraphs
    [card] = client.get("/api/news/briefing", headers=h).json()["stories"]
    assert card["excerpt"].endswith("…") and len(card["excerpt"]) <= news_store.DESCRIPTION_CHARS + 1
