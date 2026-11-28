"""Authenticated news briefing API."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from routes.auth import get_current_user
from services.news_feed import collect_stories
from services.news_store import latest_stories, stories_between

router = APIRouter(prefix="/api/news", tags=["news"])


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
    if not stories and start is None:
        stories = await collect_stories()
    if not stories and start is None:
        raise HTTPException(status_code=503, detail="News sources are temporarily unavailable. Please refresh later.")
    return {
        "fetched_at": datetime.fromtimestamp(last_fetch, timezone.utc).isoformat() if last_fetch else datetime.now(timezone.utc).isoformat(),
        "stories": stories,
    }
