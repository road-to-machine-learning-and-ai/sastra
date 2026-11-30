"""Authenticated news briefing API."""
import asyncio
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from routes.auth import get_current_user
from services.news_feed import collect_stories
from services.news_store import latest_stories, save_stories, stories_between
from services.news_summary import LANGUAGE_NAMES, story_summary

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/news", tags=["news"])

# Only one live collection at a time when the hourly collector hasn't filled the database yet.
_collect_lock = asyncio.Lock()


async def _collect_now() -> tuple[list[dict], float | None]:
    """Fetch the feeds once, save them, and serve what was saved (so the next visitor reads the DB)."""
    async with _collect_lock:
        stories, last_fetch = await latest_stories()
        if stories:
            return stories, last_fetch  # Another request filled it while we waited.
        collected = await collect_stories()
        if not collected:
            return [], None
        now = datetime.now(timezone.utc)
        try:
            await save_stories(collected, now)
            return await latest_stories()
        except Exception as e:
            logger.warning("Could not save live news stories: %s", e)
            return collected, now.timestamp()


@router.get("/briefing")
async def briefing(start: datetime | None = None, end: datetime | None = None, user: dict | None = Depends(get_current_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Sign in to view the news briefing.")
    if (start is None) != (end is None):
        raise HTTPException(status_code=422, detail="Both start and end dates are required.")
    if start is not None and end is not None:
        if start.tzinfo is None or end.tzinfo is None or start >= end:
            raise HTTPException(status_code=422, detail="Choose a valid date range with a timezone.")
        stories, last_fetch = await stories_between(start, end)
    else:
        stories, last_fetch = await latest_stories()
        if not stories:
            stories, last_fetch = await _collect_now()
    if not stories and start is None:
        raise HTTPException(status_code=503, detail="News sources are temporarily unavailable. Please refresh later.")
    return {
        "fetched_at": datetime.fromtimestamp(last_fetch, timezone.utc).isoformat() if last_fetch else datetime.now(timezone.utc).isoformat(),
        "stories": stories,
    }


@router.get("/stories/{story_id}/summary")
async def summary(story_id: str, language: str = "km", user: dict | None = Depends(get_current_user)):
    """An AI summary of one stored story, written from the article when it can be read."""
    if not user:
        raise HTTPException(status_code=401, detail="Sign in to read news summaries.")
    if language not in LANGUAGE_NAMES:
        raise HTTPException(status_code=422, detail="Unsupported summary language.")
    if len(story_id) != 64 or not all(c in "0123456789abcdef" for c in story_id):
        raise HTTPException(status_code=404, detail="Story not found.")
    try:
        result = await story_summary(story_id, language)
    except Exception as e:
        from routes.chat import _ai_error
        logger.warning("News summary failed for %s: %s", story_id, e)
        raise _ai_error(e) from e
    if result is None:
        raise HTTPException(status_code=404, detail="Story not found.")
    return result
