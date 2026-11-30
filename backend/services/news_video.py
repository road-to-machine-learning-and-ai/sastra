"""Videos that come with news stories, as URLs the news page can safely play.

Only a story's own videos count: the ones in its feed item, in the article body, or declared
by the page (og:video, a JSON-LD VideoObject). Sites also show the same playlist or channel
widget on every page; those aren't the story's video, so playlists and players outside the
article are left out.

Each video becomes one of:
- a privacy-enhanced YouTube embed (youtube-nocookie.com), or a Vimeo, Dailymotion or
  Facebook video player;
- an https video file (.mp4, .webm, .m4v) for the browser's own player.
Anything else (other players, HLS streams, plain http) is dropped.
"""
from __future__ import annotations

import html
import json
import re
from typing import Any, Iterable
from urllib.parse import parse_qs, quote, urljoin, urlsplit

MAX_VIDEOS = 3

_YOUTUBE_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
_FILE_TYPES = (".mp4", ".webm", ".m4v")
_YOUTUBE_HOSTS = {"youtube.com", "m.youtube.com", "youtube-nocookie.com", "music.youtube.com"}


def _host(url: str) -> str:
    host = (urlsplit(url).hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def _youtube(url: str) -> str:
    parts = urlsplit(url)
    host = _host(url)
    path = [p for p in parts.path.split("/") if p]
    video_id = ""
    if host == "youtu.be" and path:
        video_id = path[0]
    elif host in _YOUTUBE_HOSTS:
        if path[:1] == ["watch"]:
            video_id = (parse_qs(parts.query).get("v") or [""])[0]
        elif len(path) >= 2 and path[0] in ("embed", "shorts", "live", "v"):
            video_id = path[1]
    if video_id == "videoseries":  # a playlist, though it's as long as a video id
        return ""
    return f"https://www.youtube-nocookie.com/embed/{video_id}" if _YOUTUBE_ID.match(video_id) else ""


def _facebook(url: str) -> str:
    parts = urlsplit(url)
    if _host(url) not in ("facebook.com", "m.facebook.com", "web.facebook.com", "fb.watch"):
        return ""
    if parts.path.rstrip("/") == "/plugins/video.php":
        url = (parse_qs(parts.query).get("href") or [""])[0]
        if _host(url) not in ("facebook.com", "m.facebook.com", "web.facebook.com", "fb.watch"):
            return ""
        parts = urlsplit(url)
    if not (_host(url) == "fb.watch" or "/videos/" in parts.path or parts.path.startswith(("/watch", "/reel/"))):
        return ""
    return "https://www.facebook.com/plugins/video.php?href=" + quote(url, safe="")


def playable_video(url: str) -> str:
    """The URL to play this video with, or "" when it isn't one the news page can play."""
    url = html.unescape((url or "").strip())
    if url.startswith("//"):
        url = "https:" + url
    if not url.startswith("https://"):
        return ""
    host = _host(url)
    path = urlsplit(url).path
    if host in _YOUTUBE_HOSTS or host == "youtu.be":
        return _youtube(url)
    if host in ("vimeo.com", "player.vimeo.com"):
        found = re.search(r"/(?:video/)?(\d{6,})(?:/|$)", path)
        return f"https://player.vimeo.com/video/{found.group(1)}" if found else ""
    if host in ("dailymotion.com", "dai.ly"):
        found = re.search(r"(?:/video/|^/)([A-Za-z0-9]{5,})(?:/|$)", path.replace("/embed", ""))
        return f"https://www.dailymotion.com/embed/video/{found.group(1)}" if found else ""
    if "facebook.com" in host or host == "fb.watch":
        return _facebook(url)
    if path.lower().endswith(_FILE_TYPES):
        return url
    return ""


def unique_videos(urls: Iterable[str]) -> list[str]:
    """Playable, de-duplicated, at most MAX_VIDEOS."""
    found: list[str] = []
    for url in urls:
        video = playable_video(url)
        if video and video not in found:
            found.append(video)
        if len(found) == MAX_VIDEOS:
            break
    return found


# ---------------------------------------------------------------- in feed items (the article body)

_IFRAME_SRC = re.compile(r"""<iframe\b[^>]*?\b(?:data-src|data-lazy-src|src)=["']([^"']+)["']""", re.IGNORECASE)
_MEDIA_SRC = re.compile(r"""<(?:video|source)\b[^>]*?\bsrc=["']([^"']+)["']""", re.IGNORECASE)
# WordPress embed blocks keep the video's address as text when the feed isn't rendered.
_EMBED_WRAPPER = re.compile(r"""wp-block-embed__wrapper["'][^>]*>\s*(https://[^\s<]+)""", re.IGNORECASE)


def feed_videos(item: Any, content: str, media_ns: str) -> list[str]:
    """Videos of a feed item: video media tags and enclosures, then videos in its full text."""
    urls = []
    for tag in (f"{media_ns}content", "enclosure"):
        for el in item.iter(tag):
            kind = el.get("type") or el.get("medium") or ""
            if "video" in kind:
                urls.append(el.get("url") or "")
    for pattern in (_MEDIA_SRC, _IFRAME_SRC, _EMBED_WRAPPER):
        urls.extend(pattern.findall(content or ""))
    return unique_videos(urls)


# ---------------------------------------------------------------- on article pages

# The post body on most news sites (WordPress and others); videos elsewhere are site widgets.
_BODY = (
    "//article | //main | //*[contains(concat(' ', normalize-space(@class), ' '), ' entry-content ')]"
    " | //*[contains(concat(' ', normalize-space(@class), ' '), ' post-content ')]"
    " | //*[contains(@class, 'wp-block-embed')]"
)


def _json_ld_videos(doc: Any) -> list[str]:
    """contentUrl/embedUrl of the page's own VideoObjects (the page itself, or its `video`)."""
    urls = []
    for script in doc.xpath('//script[@type="application/ld+json"]/text()'):
        try:
            data = json.loads(script)
        except ValueError:
            continue
        nodes = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for node in nodes:
            if not isinstance(node, dict):
                continue
            videos = node.get("video")
            candidates = [node] + (videos if isinstance(videos, list) else [videos])
            for video in candidates:
                if isinstance(video, dict) and video.get("@type") == "VideoObject":
                    # The file first: a site's own player often can't be embedded elsewhere.
                    urls += [str(video.get("contentUrl") or ""), str(video.get("embedUrl") or "")]
    return urls


def page_videos(doc: Any, base_url: str = "") -> list[str]:
    """The story's videos on a parsed article page (lxml document)."""
    urls = []
    for prop in ("og:video:secure_url", "og:video:url", "og:video"):
        urls += doc.xpath(f'//meta[@property="{prop}" or @name="{prop}"]/@content')
    urls += _json_ld_videos(doc)
    for body in doc.xpath(_BODY):
        urls += body.xpath(".//iframe/@src | .//iframe/@data-src | .//iframe/@data-lazy-src")
        urls += body.xpath(".//video/@src | .//video/source/@src")
    return unique_videos(urljoin(base_url, url.strip()) if base_url else url for url in urls)
