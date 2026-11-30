"""PostgreSQL persistence for hourly news headline metadata."""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from urllib.parse import urlsplit

from sqlalchemy import select, func

from database.models import NewsStoryDB
from database.session import async_session_maker
from services.news_feed import title_key

# How far apart two copies of the same headline can be published and still count as one story.
DUPLICATE_WINDOW_SECONDS = 3 * 86400


def story_id(story: dict) -> str:
    return hashlib.sha256(story["url"].encode("utf-8")).hexdigest()


def is_google_link(url: str) -> bool:
    return (urlsplit(url or "").hostname or "").lower() == "news.google.com"


def is_readable(row: NewsStoryDB) -> bool:
    """True when a summary can be written from more than the headline: the article text or an
    excerpt is stored, or it's a direct link the collector hasn't tried to read yet."""
    if row.article_text or len(row.excerpt or "") >= 80:
        return True
    return not is_google_link(row.url) and not row.fetched_at


def stored_videos(row: NewsStoryDB) -> list[str]:
    try:
        videos = json.loads(row.videos or "[]")
    except ValueError:
        return []
    return [v for v in videos if isinstance(v, str)] if isinstance(videos, list) else []


DESCRIPTION_CHARS = 200


def short_description(text: str, limit: int = DESCRIPTION_CHARS) -> str:
    """A feed description trimmed for a card: whole words, an ellipsis when cut."""
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    cut = text[:limit]
    return (cut.rsplit(" ", 1)[0] if " " in cut[limit // 2:] else cut).rstrip(" ,;:") + "…"


def story_dict(row: NewsStoryDB) -> dict:
    return {
        "id": row.id,
        "title": row.title,
        "url": row.url,
        "source": row.source,
        "region": row.region,
        "sector": row.sector,
        "language": row.language or "en",
        "published_at": datetime.fromtimestamp(row.published_at, timezone.utc).isoformat(),
        "readable": is_readable(row),
        "has_video": bool(stored_videos(row)),
        # The story's own photo (from its feed or article page), or "" when there's none yet.
        "image_url": row.image_url or "",
        # The publisher's own short description from its feed (for story cards), or "".
        "excerpt": short_description(row.excerpt or ""),
    }


def _fill_text(row: NewsStoryDB, story: dict) -> None:
    """Add what a newer copy of the story has and the stored one lacks."""
    if not row.article_text and story.get("article_text"):
        row.article_text = story["article_text"]
    if not row.excerpt and story.get("excerpt"):
        row.excerpt = story["excerpt"]
    if not row.image_url and story.get("image_url"):
        row.image_url = story["image_url"]
    if not stored_videos(row) and story.get("videos"):
        row.videos = json.dumps(story["videos"])


async def save_stories(stories: list[dict], collected_at: datetime) -> int:
    """Store new stories; returns how many were added. A headline already stored under another
    link isn't stored twice: if the stored copy is a Google News redirect and this one is the
    publisher's own link, the stored copy gets its link and text instead."""
    now = collected_at.timestamp()
    inserted = 0
    seen_ids: set[str] = set()
    published = [datetime.fromisoformat(s["published_at"]).timestamp() for s in stories]
    since = min(published, default=now) - DUPLICATE_WINDOW_SECONDS
    async with async_session_maker() as session:
        recent = (await session.execute(
            select(NewsStoryDB).where(NewsStoryDB.published_at >= since)
        )).scalars().all()
        by_title: dict[str, NewsStoryDB] = {}
        for row in recent:
            by_title.setdefault(title_key(row.title), row)
        for story in stories:
            key = story_id(story)
            if key in seen_ids:
                continue
            seen_ids.add(key)
            existing = await session.get(NewsStoryDB, key)
            if existing:
                existing.last_seen_at = now
                _fill_text(existing, story)
                continue
            twin = by_title.get(title_key(story["title"]))
            if twin is not None:
                twin.last_seen_at = now
                if is_google_link(twin.url) and not is_google_link(story["url"]):
                    twin.article_url = twin.article_url or story["url"]
                    _fill_text(twin, story)
                continue
            row = NewsStoryDB(
                id=key,
                title=story["title"],
                url=story["url"],
                source=story["source"][:256],
                region=story["region"],
                sector=story.get("sector", "general"),
                published_at=datetime.fromisoformat(story["published_at"]).timestamp(),
                first_seen_at=now,
                last_seen_at=now,
                source_url=story.get("source_url", ""),
                language=story.get("language", "en"),
                excerpt=story.get("excerpt", ""),
                article_text=story.get("article_text", ""),
                image_url=story.get("image_url", ""),
                videos=json.dumps(story.get("videos") or []),
            )
            session.add(row)
            by_title[title_key(story["title"])] = row
            inserted += 1
        await session.commit()
    return inserted


def _distinct_readable_first(rows: list[NewsStoryDB]) -> list[NewsStoryDB]:
    """One row per headline (the readable copy when there are two), readable stories first,
    newest first within each."""
    ordered = sorted(rows, key=lambda row: (not is_readable(row), -row.published_at))
    seen: set[str] = set()
    distinct = []
    for row in ordered:
        key = title_key(row.title)
        if key not in seen:
            seen.add(key)
            distinct.append(row)
    return distinct


def is_khmer_text(text: str) -> bool:
    """True when the text is written mainly in Khmer script."""
    khmer = len(re.findall(r"[\u1780-\u17ff]", text or ""))
    return khmer > 0 and khmer >= len(re.findall(r"[A-Za-z]", text or ""))


def _title_terms(title: str) -> set[str]:
    """Comparable pieces of a headline: longer Latin words, or Khmer character trigrams."""
    if is_khmer_text(title):
        grams: set[str] = set()
        for run in re.findall(r"[\u1780-\u17ff]+", title):
            grams.update(run[i:i + 3] for i in range(len(run) - 2))
        return grams
    stop = {"with", "from", "that", "this", "have", "says", "said", "over", "after", "into", "about", "cambodia", "cambodian"}
    return {w for w in re.findall(r"[a-z0-9]{4,}", title.casefold()) if w not in stop}


async def related_stories(key: str, limit: int = 4, days: float = 3) -> list[dict]:
    """Other outlets' headlines about the same story (similar wording, within a few days):
    a quick way for readers to see whether a report is corroborated."""
    async with async_session_maker() as session:
        story = await session.get(NewsStoryDB, key)
        if story is None:
            return []
        rows = (await session.execute(
            select(NewsStoryDB)
            .where(
                NewsStoryDB.id != key,
                NewsStoryDB.published_at >= story.published_at - days * 86400,
                NewsStoryDB.published_at <= story.published_at + days * 86400,
            )
            .order_by(NewsStoryDB.published_at.desc())
            .limit(500)
        )).scalars().all()
    terms = _title_terms(story.title)
    if len(terms) < 3:
        return []
    scored = []
    for row in rows:
        if row.source.casefold() == story.source.casefold():
            continue
        other = _title_terms(row.title)
        if not other:
            continue
        overlap = len(terms & other) / min(len(terms), len(other))
        if overlap >= 0.45:
            scored.append((overlap, row))
    scored.sort(key=lambda item: (-item[0], -item[1].published_at))
    seen_sources: set[str] = set()
    related = []
    for _, row in scored:
        if row.source.casefold() in seen_sources:
            continue
        seen_sources.add(row.source.casefold())
        related.append(story_dict(row))
        if len(related) == limit:
            break
    return related


async def get_story(key: str) -> NewsStoryDB | None:
    async with async_session_maker() as session:
        return await session.get(NewsStoryDB, key)


async def latest_stories(limit_per_group: int = 50) -> tuple[list[dict], float | None]:
    """Recent stories: up to `limit_per_group` each of English Cambodia, Khmer and world news,
    taking the ones readers can get a summary of before headline-only ones."""
    async with async_session_maker() as session:
        last_fetch = (await session.execute(select(func.max(NewsStoryDB.last_seen_at)))).scalar_one()
        picked: list[NewsStoryDB] = []
        for region in ("Cambodia", "World"):
            rows = (await session.execute(
                select(NewsStoryDB)
                .where(NewsStoryDB.region == region)
                .order_by(NewsStoryDB.published_at.desc())
                .limit(limit_per_group * 4)
            )).scalars().all()
            counts: dict[str, int] = {}
            for row in _distinct_readable_first(rows):
                group = row.language or "en"
                if counts.get(group, 0) >= limit_per_group:
                    continue
                counts[group] = counts.get(group, 0) + 1
                picked.append(row)
    picked.sort(key=lambda row: row.published_at, reverse=True)
    return [story_dict(row) for row in picked], last_fetch


async def stories_between(start: datetime, end: datetime, limit: int = 500) -> tuple[list[dict], float | None]:
    """Return stored headlines published within a selected calendar period."""
    async with async_session_maker() as session:
        last_fetch = (await session.execute(select(func.max(NewsStoryDB.last_seen_at)))).scalar_one()
        rows = (await session.execute(
            select(NewsStoryDB)
            .where(NewsStoryDB.published_at >= start.timestamp(), NewsStoryDB.published_at < end.timestamp())
            .order_by(NewsStoryDB.published_at.desc())
            .limit(limit)
        )).scalars().all()
    rows = sorted(_distinct_readable_first(rows), key=lambda row: row.published_at, reverse=True)
    return [story_dict(row) for row in rows], last_fetch


# Words that on their own mean the user wants news.
NEWS_TERMS = (
    "news", "headline", "breaking", "current events", "what happened", "happening",
    "ព័ត៌មាន", "ដំណឹង", "ព្រឹត្តិការណ៍", "ហេតុការណ៍",
)
# Has something come out yet? ("new of" / "new about" is a common way of writing "news of".)
RELEASE_PATTERN = re.compile(
    r"\b(release date|released?|launch(ed)?|out yet|come out|came out|new (of|about|on))\b"
)
# Time words only count in a question that isn't about the user's own document.
TIME_PATTERN = re.compile(r"\b(latest|recent(ly)?|today|yesterday|this week)\b")
TIME_TERMS_KM = ("ថ្ងៃនេះ", "ថ្មីៗ", "ម្សិលមិញ", "សប្តាហ៍នេះ")
QUESTION_PATTERN = re.compile(r"^\s*(what|who|when|where|which|is|are|was|were|did|does|has|have|any|tell me)\b|\?\s*$")
DOCUMENT_TERMS = ("this document", "the document", "this file", "the file", "attached", "ឯកសារ")
# With a document attached, only an explicit request for live news counts.
LIVE_NEWS_TERMS = (
    "latest news", "today's news", "news today", "breaking news", "current news",
    "ព័ត៌មានថ្មីៗ", "ព័ត៌មានថ្ងៃនេះ", "ព័ត៌មានចុងក្រោយ",
)


def is_news_query(query: str, has_documents: bool = False) -> bool:
    lower = query.casefold()
    if has_documents:
        return any(term in lower for term in LIVE_NEWS_TERMS)
    if any(term in lower for term in NEWS_TERMS) or RELEASE_PATTERN.search(lower):
        return True
    if any(term in lower for term in DOCUMENT_TERMS):
        return False
    has_time = bool(TIME_PATTERN.search(lower)) or any(term in lower for term in TIME_TERMS_KM)
    is_question = bool(QUESTION_PATTERN.search(lower)) or lower.lstrip().startswith("តើ")
    return has_time and is_question


SECTOR_TERMS = {
    "sports": ("sport", "football", "កីឡា"),
    "politics": ("government", "politic", "policy", "រដ្ឋាភិបាល", "នយោបាយ"),
    "business": ("business", "econom", "market", "investment", "សេដ្ឋកិច្ច", "ពាណិជ្ជកម្ម"),
    "startups": ("startup", "entrepreneur", "ធុរកិច្ចថ្មី"),
    "technology": ("technology", "tech", "digital", "បច្ចេកវិទ្យា"),
    "agriculture": ("agricultur", "farm", "កសិកម្ម"),
    "health": ("health", "medicine", "សុខភាព"),
    "education": ("education", "school", "university", "អប់រំ"),
    "environment": ("environment", "climate", "បរិស្ថាន"),
    "culture": ("culture", "tourism", "វប្បធម៌", "ទេសចរណ៍"),
}
# Khmer words that say "news"/"Cambodia"/time rather than what the news is about.
KHMER_STOP_PHRASES = (
    "ព័ត៌មាន", "ដំណឹង", "ថ្មីៗ", "ថ្ងៃនេះ", "ម្សិលមិញ", "កម្ពុជា", "ខ្មែរ", "ពិភពលោក", "តើ", "អំពី",
    "ប្រាប់", "សូម", "ខ្ញុំ", "មាន", "អ្វី", "ខ្លះ", "ដែល", "និង", "នៅ",
)


def _khmer_grams(text: str) -> set[str]:
    """Character trigrams of the Khmer text: Khmer has no spaces between words."""
    for phrase in KHMER_STOP_PHRASES:
        text = text.replace(phrase, " ")
    grams: set[str] = set()
    for run in re.findall(r"[ក-៿]+", text):
        grams.update(run[i:i + 3] for i in range(len(run) - 2))
    return grams


async def search_stories(query: str, limit: int = 6) -> list[dict]:
    """Rank recent stored headlines for a news question; never fetch external data."""
    lower = query.casefold()
    wanted_sectors = {
        sector for sector, terms in SECTOR_TERMS.items() if any(term in lower for term in terms)
    }
    cambodia_requested = any(term in lower for term in ("cambodia", "cambodian", "khmer", "កម្ពុជា", "ខ្មែរ"))
    world_requested = any(term in lower for term in ("world", "global", "international", "ពិភពលោក"))
    words = {word for word in re.findall(r"[a-z]{3,}", lower) if word not in {
        "the", "and", "for", "about", "what", "happened", "latest", "recent", "today", "news", "headline",
        "cambodia", "cambodian", "khmer", "world", "global", "international", "please", "tell", "show",
    }}
    grams = _khmer_grams(query)
    async with async_session_maker() as session:
        rows = (await session.execute(
            select(NewsStoryDB).order_by(NewsStoryDB.published_at.desc()).limit(500)
        )).scalars().all()
    if cambodia_requested and not world_requested:
        rows = [row for row in rows if row.region == "Cambodia"]
    elif world_requested and not cambodia_requested:
        rows = [row for row in rows if row.region == "World"]

    def score(row: NewsStoryDB) -> tuple[int, float]:
        title = row.title.casefold()
        sector = row.sector.casefold()
        points = sum(2 for word in words if word in title)
        if grams:
            shared = sum(1 for gram in grams if gram in row.title)
            if shared >= max(2, len(grams) // 3):
                points += 4
        if wanted_sectors and sector in wanted_sectors:
            points += 5
        if cambodia_requested and row.region == "Cambodia":
            points += 4
        if world_requested and row.region == "World":
            points += 4
        if not world_requested and row.region == "Cambodia":
            points += 1
        # A Khmer question prefers Khmer headlines, and vice versa.
        if grams and (row.language or "en") == "km":
            points += 1
        return points, row.published_at

    if wanted_sectors or words or grams:
        rows = [row for row in rows if score(row)[0] > (1 if not world_requested else 0)]
    rows.sort(key=score, reverse=True)
    return [story_dict(row) for row in rows[:limit]]
