"""PostgreSQL persistence for hourly news headline metadata."""
from __future__ import annotations

import hashlib
import re
from datetime import datetime, timezone

from sqlalchemy import select, func

from database.models import NewsStoryDB
from database.session import async_session_maker


def story_id(story: dict) -> str:
    return hashlib.sha256(story["url"].encode("utf-8")).hexdigest()


async def save_stories(stories: list[dict], collected_at: datetime) -> int:
    now = collected_at.timestamp()
    inserted = 0
    seen_ids: set[str] = set()
    async with async_session_maker() as session:
        for story in stories:
            key = story_id(story)
            if key in seen_ids:
                continue
            seen_ids.add(key)
            existing = await session.get(NewsStoryDB, key)
            if existing:
                existing.last_seen_at = now
                continue
            session.add(NewsStoryDB(
                id=key,
                title=story["title"],
                url=story["url"],
                source=story["source"][:256],
                region=story["region"],
                sector=story.get("sector", "general"),
                published_at=datetime.fromisoformat(story["published_at"]).timestamp(),
                first_seen_at=now,
                last_seen_at=now,
            ))
            inserted += 1
        await session.commit()
    return inserted


async def latest_stories(limit_per_region: int = 50) -> tuple[list[dict], float | None]:
    async with async_session_maker() as session:
        last_fetch = (await session.execute(select(func.max(NewsStoryDB.last_seen_at)))).scalar_one()
        stories = []
        for region in ("Cambodia", "World"):
            rows = (await session.execute(
                select(NewsStoryDB)
                .where(NewsStoryDB.region == region)
                .order_by(NewsStoryDB.published_at.desc())
                .limit(limit_per_region)
            )).scalars().all()
            stories.extend({
                "title": row.title,
                "url": row.url,
                "source": row.source,
                "region": row.region,
                "sector": row.sector,
                "published_at": datetime.fromtimestamp(row.published_at, timezone.utc).isoformat(),
            } for row in rows)
    return stories, last_fetch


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
        stories = [{
            "title": row.title,
            "url": row.url,
            "source": row.source,
            "region": row.region,
            "sector": row.sector,
            "published_at": datetime.fromtimestamp(row.published_at, timezone.utc).isoformat(),
        } for row in rows]
    return stories, last_fetch


NEWS_TERMS = ("news", "headline", "latest", "recent", "today", "yesterday", "current events", "what happened", "release date", "out yet", "ព័ត៌មាន", "ដំណឹង", "ថ្មីៗ", "ថ្ងៃនេះ")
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


def is_news_query(query: str) -> bool:
    lower = query.casefold()
    return any(term in lower for term in NEWS_TERMS) or bool(re.search(r"\b(new|release|released|launch|launched)\b", lower))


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
        if wanted_sectors and sector in wanted_sectors:
            points += 5
        if cambodia_requested and row.region == "Cambodia":
            points += 4
        if world_requested and row.region == "World":
            points += 4
        if not world_requested and row.region == "Cambodia":
            points += 1
        return points, row.published_at

    if wanted_sectors or words:
        rows = [row for row in rows if score(row)[0] > (1 if not world_requested else 0)]
    rows.sort(key=score, reverse=True)
    return [{
        "title": row.title,
        "url": row.url,
        "source": row.source,
        "region": row.region,
        "sector": row.sector,
        "published_at": datetime.fromtimestamp(row.published_at, timezone.utc).isoformat(),
    } for row in rows[:limit]]
