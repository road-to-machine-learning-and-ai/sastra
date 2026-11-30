"""Fetch recent source-linked headlines for the hourly collector.

Two kinds of source:
- Publishers' own RSS feeds: the Khmer-language press (Google News has no Khmer edition), English
  Cambodian outlets and a few world outlets. Their links go straight to the article, and many
  carry the whole article (content:encoded), so these are the stories readers get summaries of.
- Google News search feeds (English): broad coverage of Cambodia and the world by topic. Their
  links are news.google.com redirects, so `source_url` keeps the publisher's site for a later
  lookup. When a publisher feed has the same headline, its direct link is kept instead.
"""
from __future__ import annotations

import asyncio
import html
import re
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import quote, urlsplit
import xml.etree.ElementTree as ET

import httpx

from services.news_video import feed_videos

# Sector "" sorts each headline into a sector by its keywords (see guess_sector).
FEEDS = (
    ("Cambodia", "", "Cambodia news when:1d"),
    ("Cambodia", "", "site:phnompenhpost.com Cambodia when:1d"),
    ("Cambodia", "", "site:cambodianess.com Cambodia when:1d"),
    ("Cambodia", "", "site:akp.gov.kh Cambodia when:1d"),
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

# (feed URL, publisher name, region). Cambodia: a mix of state, private and independent outlets.
# World: outlets whose article pages the collector can read (checked: France 24's can't be).
PUBLISHER_FEEDS = (
    ("https://postkhmer.com/feed", "Post Khmer", "Cambodia"),
    ("https://dap-news.com/feed/", "DAP News", "Cambodia"),
    ("https://www.kampucheathmey.com/feed", "Kampuchea Thmey", "Cambodia"),
    ("https://www.tvk.gov.kh/feed/", "TVK", "Cambodia"),
    ("https://bayontv.com.kh/feed", "Bayon TV", "Cambodia"),
    ("https://www.vodkhmer.news/feed/", "VOD Khmer", "Cambodia"),
    ("https://www.rfa.org/arc/outboundfeeds/khmer/rss/", "RFA Khmer", "Cambodia"),
    ("https://www.cambodiadaily.com/feed/", "Cambodia Daily", "Cambodia"),
    ("https://phnompenhpost.com/feed/", "Phnom Penh Post", "Cambodia"),
    ("https://cambojanews.com/feed/", "CamboJA News", "Cambodia"),
    ("https://feeds.bbci.co.uk/news/world/rss.xml", "BBC News", "World"),
    ("https://www.aljazeera.com/xml/rss/all.xml", "Al Jazeera", "World"),
    ("https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml", "CNA", "World"),
    ("https://thediplomat.com/feed/", "The Diplomat", "World"),
)

USER_AGENT = "Mozilla/5.0 (compatible; SastraAI-News/1.0)"
# Feeds such as The Diplomat's list weeks of stories; only recent ones are news.
MAX_STORY_AGE = timedelta(days=3)
# Full text shorter than this is a teaser, not the article.
ARTICLE_MIN_CHARS = 300
ARTICLE_MAX_CHARS = 12_000
CONTENT_ENCODED = "{http://purl.org/rss/1.0/modules/content/}encoded"
MEDIA_NS = "{http://search.yahoo.com/mrss/}"

CAMBODIA_TERMS = (
    "cambodia", "cambodian", "khmer", "phnom penh", "siem reap", "angkor", "sihanoukville",
    "bakong", "mekong", "battambang", "kampot", "hun manet", "hun sen",
)
CAMBODIA_SOURCES = (
    "khmer times", "phnom penh post", "cambodianess", "akp", "agence kampuchea presse",
    "camboja", "kiripost", "cambodia daily", "b2b cambodia",
)

# Headline keywords -> sector, for publisher feeds that don't come pre-sorted (English + Khmer).
SECTOR_KEYWORDS = {
    "sports": ("sport", "football", "athlet", "កីឡា", "បាល់ទាត់", "ប្រដាល់"),
    "politics": ("government", "politic", "minister", "election", "parliament", "diplomat",
                 "រដ្ឋាភិបាល", "នយោបាយ", "រដ្ឋមន្ត្រី", "បោះឆ្នោត", "រដ្ឋសភា", "ការទូត", "នាយករដ្ឋមន្ត្រី"),
    "business": ("business", "econom", "market", "investment", "trade", "export",
                 "សេដ្ឋកិច្ច", "ពាណិជ្ជកម្ម", "វិនិយោគ", "ទីផ្សារ", "នាំចេញ"),
    "technology": ("technology", "digital", "internet", "cyber", "បច្ចេកវិទ្យា", "ឌីជីថល", "អនឡាញ"),
    "agriculture": ("agricultur", "farm", "rice", "crop", "កសិកម្ម", "កសិករ", "ស្រូវ"),
    "health": ("health", "hospital", "disease", "medic", "សុខាភិបាល", "សុខភាព", "មន្ទីរពេទ្យ", "ជំងឺ"),
    "education": ("education", "school", "student", "university", "អប់រំ", "សាលា", "សិស្ស", "សាកលវិទ្យាល័យ"),
    "environment": ("environment", "climate", "forest", "flood", "បរិស្ថាន", "អាកាសធាតុ", "ព្រៃឈើ", "ទឹកជំនន់"),
    "culture": ("culture", "tourism", "heritage", "temple", "វប្បធម៌", "ទេសចរណ៍", "បេតិកភណ្ឌ", "ប្រាសាទ"),
}

_KHMER = re.compile(r"[ក-៿]")
_INVISIBLE = re.compile(r"[\u200b\u200c\u200d\ufeff]")
_TAGS = re.compile(r"<[^>]+>")


def is_khmer(text: str) -> bool:
    """True when the text is written mainly in Khmer script."""
    khmer = len(_KHMER.findall(text or ""))
    latin = len(re.findall(r"[A-Za-z]", text or ""))
    return khmer > 0 and khmer >= latin


def clean_title(title: str, source: str) -> str:
    """Normalise whitespace, drop zero-width characters and Google's " - Publisher" suffix."""
    title = _INVISIBLE.sub("", html.unescape(title or ""))
    title = " ".join(title.split())
    suffix = f" - {source.strip()}" if source.strip() else ""
    if suffix and title.endswith(suffix):
        title = title[: -len(suffix)].rstrip()
    return title


def clean_excerpt(text: str, limit: int = 600) -> str:
    text = _TAGS.sub(" ", html.unescape(text or ""))
    text = _INVISIBLE.sub("", text)
    text = " ".join(text.split())
    # WordPress feeds end their excerpt with "The post … appeared first on …".
    text = re.sub(r"\s*The post .{0,300} appeared first on .{0,120}\.?$", "", text)
    text = re.sub(r"\s*\[(…|\.\.\.|&#8230;)\]\s*$", "…", text)
    return text[:limit].strip()


_DROP_BLOCKS = re.compile(r"(?is)<(script|style|figure|noscript|iframe)\b.*?</\1\s*>")
_BLOCK_ENDS = re.compile(r"(?i)</(p|h[1-6]|li|blockquote|div)\s*>|<br\s*/?>")
_APPEARED_FIRST = re.compile(r"^The post .{0,300} appeared first on .{0,120}$")


def article_text_from_html(markup: str) -> str:
    """The paragraphs of a feed's full-text HTML (content:encoded), or "" when it's only a teaser."""
    text = _DROP_BLOCKS.sub(" ", markup or "")
    text = _BLOCK_ENDS.sub("\n\n", text)
    text = _INVISIBLE.sub("", html.unescape(_TAGS.sub(" ", text)))
    paragraphs = [" ".join(p.split()) for p in text.split("\n\n")]
    paragraphs = [p for p in paragraphs if p and not _APPEARED_FIRST.match(p)]
    joined = "\n\n".join(paragraphs)
    return joined[:ARTICLE_MAX_CHARS] if len(joined) >= ARTICLE_MIN_CHARS else ""


_IMG_SRC = re.compile(r"""<img\b[^>]*?\bsrc=["'](https://[^"']+)["']""", re.IGNORECASE)


def feed_image(item: ET.Element, content: str) -> str:
    """The story's photo from the feed (media tags, an image enclosure, or the first <img>), or ""."""
    for tag in (f"{MEDIA_NS}content", f"{MEDIA_NS}thumbnail", "enclosure"):
        for el in item.iter(tag):
            url = (el.get("url") or "").strip()
            kind = el.get("type") or el.get("medium") or "image"
            if url.startswith("https://") and "image" in kind:
                return url
    found = _IMG_SRC.search(content or "")
    return html.unescape(found.group(1)) if found else ""


def guess_sector(title: str, default: str = "general") -> str:
    lower = title.casefold()
    for sector, words in SECTOR_KEYWORDS.items():
        if any(word in lower for word in words):
            return sector
    return default


def _site(url: str) -> str:
    parts = urlsplit(url or "")
    return f"{parts.scheme}://{parts.netloc}" if parts.scheme and parts.netloc else ""


def _is_cambodian(title: str, source: str) -> bool:
    if is_khmer(title):
        return True  # The Khmer-language press is Cambodian news.
    title_lower = title.casefold()
    source_lower = source.casefold()
    return any(term in title_lower for term in CAMBODIA_TERMS) or any(
        name in source_lower for name in CAMBODIA_SOURCES
    )


def parse_feed(
    xml: bytes,
    region: str,
    sector: str = "general",
    *,
    source_name: str = "",
    site_url: str = "",
) -> list[dict]:
    """RSS items -> story dicts. `sector=""` sorts each headline by its keywords."""
    root = ET.fromstring(xml.lstrip())  # some feeds start with a blank line
    stories = []
    for item in root.findall("./channel/item"):
        source_el = item.find("source")
        source = (source_el.text if source_el is not None and source_el.text else source_name or "").strip()
        source = html.unescape(source)
        title = clean_title(item.findtext("title") or "", source)
        link = (item.findtext("link") or "").strip()
        raw_date = item.findtext("pubDate") or ""
        try:
            published = parsedate_to_datetime(raw_date).astimezone(timezone.utc)
        except (TypeError, ValueError):
            continue
        if not title or not link.startswith("https://"):
            continue
        if region == "Cambodia" and not _is_cambodian(title, source):
            continue
        source_url = (source_el.get("url") if source_el is not None else "") or site_url or _site(link)
        is_google = "news.google.com" in link
        excerpt = "" if is_google else clean_excerpt(item.findtext("description") or "")
        content = "" if is_google else item.findtext(CONTENT_ENCODED) or ""
        stories.append({
            "title": title,
            "url": link,
            "source": source or "News source",
            "source_url": source_url,
            "published_at": published.isoformat(),
            "region": region,
            "sector": sector or guess_sector(title, "world" if region == "World" else "general"),
            "language": "km" if is_khmer(title) else "en",
            "excerpt": excerpt,
            "article_text": article_text_from_html(content),
            "image_url": "" if is_google else feed_image(item, content),
            "videos": [] if is_google else feed_videos(item, content, MEDIA_NS),
        })
    return stories


async def fetch_feed(client: httpx.AsyncClient, region: str, sector: str, query: str) -> list[dict]:
    """One Google News search feed (English edition: Google News has no Khmer edition)."""
    url = f"https://news.google.com/rss/search?q={quote(query)}&hl=en-US&gl=US&ceid=US:en"
    response = await client.get(url)
    response.raise_for_status()
    return parse_feed(response.content, region, sector)


async def fetch_publisher_feed(client: httpx.AsyncClient, url: str, source_name: str, region: str) -> list[dict]:
    response = await client.get(url)
    response.raise_for_status()
    return parse_feed(response.content, region, "", source_name=source_name, site_url=_site(str(response.url)))


def is_readable(story: dict) -> bool:
    """True when a summary can be written from more than the headline: the feed carried the
    article or an excerpt, or the link goes straight to the publisher (the collector reads it)."""
    return bool(story.get("article_text")) or len(story.get("excerpt") or "") >= 80 or (
        "news.google.com" not in story["url"]
    )


def _richness(story: dict) -> tuple[bool, bool, int]:
    return bool(story.get("article_text")), "news.google.com" not in story["url"], len(story.get("excerpt") or "")


def _pick(stories: list[dict], *, per_source: int, per_sector: int, total: int) -> list[dict]:
    picked: list[dict] = []
    source_counts: dict[str, int] = {}
    sector_counts: dict[str, int] = {}
    for story in stories:
        source = story["source"].casefold()
        sector = story["sector"]
        if source_counts.get(source, 0) >= per_source or sector_counts.get(sector, 0) >= per_sector:
            continue
        source_counts[source] = source_counts.get(source, 0) + 1
        sector_counts[sector] = sector_counts.get(sector, 0) + 1
        picked.append(story)
        if len(picked) == total:
            break
    return picked


def title_key(title: str) -> str:
    """Headlines compared across feeds: case, spacing and trailing punctuation aside."""
    return " ".join(title.casefold().split()).rstrip(" .!?:;,-–—")


async def collect_stories() -> list[dict]:
    """Up to 50 English Cambodia stories, 50 Khmer-language stories and 50 world stories,
    the ones readers can get a summary of first."""
    async with httpx.AsyncClient(timeout=12, follow_redirects=True, headers={"User-Agent": USER_AGENT}) as client:
        results = await asyncio.gather(
            *(fetch_feed(client, region, sector, query) for region, sector, query in FEEDS),
            *(fetch_publisher_feed(client, url, name, region) for url, name, region in PUBLISHER_FEEDS),
            return_exceptions=True,
        )
    oldest = (datetime.now(timezone.utc) - MAX_STORY_AGE).isoformat()
    by_title: dict[str, dict] = {}
    for result in results:
        if isinstance(result, BaseException):
            continue
        for story in result:
            if story["published_at"] < oldest:
                continue
            key = title_key(story["title"])
            # The same headline from Google News and the publisher's feed: keep the direct link.
            if key not in by_title or _richness(story) > _richness(by_title[key]):
                by_title[key] = story
    stories = sorted(by_title.values(), key=lambda story: story["published_at"], reverse=True)
    stories.sort(key=lambda story: not is_readable(story))  # stable: newest first within each
    cambodia_en = [s for s in stories if s["region"] == "Cambodia" and s["language"] != "km"]
    cambodia_km = [s for s in stories if s["region"] == "Cambodia" and s["language"] == "km"]
    world = [s for s in stories if s["region"] == "World"]
    return (
        _pick(cambodia_en, per_source=8, per_sector=10, total=50)
        + _pick(cambodia_km, per_source=10, per_sector=20, total=50)
        + _pick(world, per_source=50, per_sector=8, total=50)
    )
