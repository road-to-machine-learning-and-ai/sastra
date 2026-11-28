"""Public "Book Demo" contact request API.

Unauthenticated: the public marketing site posts here so a visitor can request a
demo without an account. Stores the lead in Postgres (demo_requests table).
"""
import logging
import re
import time
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database.models import DemoRequestDB
from database.session import get_db_session

logger = logging.getLogger("cambo.routes.demo")
router = APIRouter(prefix="/api/demo", tags=["demo"])

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class DemoRequestIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    email: str = Field(..., max_length=128)
    message: str | None = Field(None, max_length=2000)


class DemoRequestOut(BaseModel):
    ok: bool
    id: str


@router.post("/request", response_model=DemoRequestOut)
async def create_demo_request(
    payload: DemoRequestIn,
    db: AsyncSession = Depends(get_db_session),
):
    email = payload.email.lower().strip()
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")

    existing = (
        await db.execute(
            select(DemoRequestDB.id).where(DemoRequestDB.email == email)
        )
    ).first()

    entry = DemoRequestDB(
        id=uuid.uuid4().hex[:16],
        name=payload.name.strip(),
        email=email,
        message=(payload.message or "").strip() or None,
        created_at=time.time(),
    )
    db.add(entry)
    await db.commit()

    logger.info(
        "Demo request %s from %s (repeat=%s)",
        entry.id, email, existing is not None,
    )
    return DemoRequestOut(ok=True, id=entry.id)