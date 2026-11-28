"""Fetch recent source-linked headlines for the hourly collector."""
from __future__ import annotations

import asyncio
from datetime import timezone
from email.utils import parsedate_to_datetime
from urllib.parse import quote
import xml.etree.ElementTree as ET

import httpx

FEEDS = (
    ("Cambodia", "general", "Cambodia news when:1d"),
    ("Cambodia", "general", "site:phnompenhpost.com Cambodia when:1d"),
    ("Cambodia", "general", "site:cambodianess.com Cambodia when:1d"),
    ("Cambodia", "general", "site:akp.gov.kh Cambodia when:1d"),
    ("Cambodia", "politics", "Cambodia government politics diplomacy when:1d"),
    ("Cambodia", "business", "Cambodia business economy investment trade when:1d"),
    ("Cambodia", "startups", "Cambodia startups entrepreneurs venture funding when:1d"),
    ("Cambodia", "technology", "Cambodia technology science digital when:1d"),
    ("Cambodia", "agriculture", "Cambodia agriculture farmers food crops when:1d"),
    ("Cambodia", "sports", "Cambodia sports football athletes when:1d"),
    ("Cambodia", "health", "Cambodia healthcare public health when:1d"),
    ("Cambodia", "education", "Cambodia schools universities education when:1d"),
    ("Cambodia", "environment", "Cambodia climate environment energy when:1d"),
    ("Cambodia", "culture", "Cambodia culture tourism arts when:1d"),
    ("World", "world", "world news politics economy technology health science when:1d"),
    ("World", "region", "Southeast Asia news economy politics technology when:1d"),
    ("World", "government", "world government policy diplomacy when:1d"),
    ("World", "startups", "world startups venture funding when:1d"),
    ("World", "technology", "world technology science AI when:1d"),
    ("World", "agriculture", "world agriculture farming food security when:1d"),
    ("World", "sports", "world sports football athletics when:1d"),
    ("World", "health", "world public health medicine when:1d"),
    ("World", "education", "world education universities when:1d"),
    ("World", "environment", "world climate environment energy when:1d"),
)
CAMBODIA_TERMS = (
    "cambodia", "cambodian", "khmer", "phnom penh", "siem reap",
    "angkor", "sihanoukville", "bakong", "mekong",
)
CAMBODIA_SOURCES = ("khmer times", "phnom penh post", "cambodianess")


def parse_feed(xml: bytes, region: str, sector: str = "general") -> list[dict]:
    root = ET.fromstring(xml)
    stories = []
    for item in root.findall("./channel/item"):
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        source = (item.findtext("source") or "").strip()
        raw_date = item.findtext("pubDate") or ""
        try:
            published = parsedate_to_datetime(raw_date).astimezone(timezone.utc)
        except (TypeError, ValueError):
            continue
        if not title or not link or not link.startswith("https://"):
            continue
        if region == "Cambodia":
            title_lower = title.casefold()
            source_lower = source.casefold()
            if not any(term in title_lower for term in CAMBODIA_TERMS) and not any(
                name in source_lower for name in CAMBODIA_SOURCES
            ):
                continue
        stories.append({
            "title": title,
            "url": link,
            "source": source or "News source",
            "published_at": published.isoformat(),
            "region": region,
            "sector": sector,
        })
    return stories


async def fetch_feed(client: httpx.AsyncClient, region: str, sector: str, query: str) -> list[dict]:
    url = f"https://news.google.com/rss/search?q={quote(query)}&hl=en-US&gl=US&ceid=US:en"
    response = await client.get(url)
    response.raise_for_status()
    return parse_feed(response.content, region, sector)


async def collect_stories() -> list[dict]:
    async with httpx.AsyncClient(timeout=12, follow_redirects=True) as client:
        results = await asyncio.gather(
            *(fetch_feed(client, region, sector, query) for region, sector, query in FEEDS),
            return_exceptions=True,
        )
    stories: list[dict] = []
    seen: set[str] = set()
    for result in results:
        if isinstance(result, BaseException):
            continue
        for story in result:
            key = story["title"].casefold()
            if key not in seen:
                seen.add(key)
                stories.append(story)
    stories.sort(key=lambda story: story["published_at"], reverse=True)
    cambodia = []
    source_counts: dict[str, int] = {}
    sector_counts: dict[str, int] = {}
    for story in stories:
        if story["region"] != "Cambodia":
            continue
        source = story["source"].casefold()
        if source_counts.get(source, 0) >= 5:
            continue
        sector = story["sector"]
        if sector_counts.get(sector, 0) >= 8:
            continue
        source_counts[source] = source_counts.get(source, 0) + 1
        sector_counts[sector] = sector_counts.get(sector, 0) + 1
        cambodia.append(story)
        if len(cambodia) == 50:
            break
    world = []
    world_sector_counts: dict[str, int] = {}
    for story in stories:
        if story["region"] != "World":
            continue
        sector = story["sector"]
        if world_sector_counts.get(sector, 0) >= 8:
            continue
        world_sector_counts[sector] = world_sector_counts.get(sector, 0) + 1
        world.append(story)
        if len(world) == 50:
            break
    return cambodia + world
