"""Authenticated news briefing API."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from routes.auth import get_current_user
from services.news_feed import collect_stories
from services.news_store import latest_stories

router = APIRouter(prefix="/api/news", tags=["news"])


@router.get("/briefing")
async def briefing(user: dict | None = Depends(get_current_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Sign in to view the news briefing.")
    stories, last_fetch = await latest_stories()
    if not stories:
        stories = await collect_stories()
    if not stories:
        raise HTTPException(status_code=503, detail="News sources are temporarily unavailable. Please refresh later.")
    return {
        "fetched_at": datetime.fromtimestamp(last_fetch, timezone.utc).isoformat() if last_fetch else datetime.now(timezone.utc).isoformat(),
        "stories": stories,
    }
