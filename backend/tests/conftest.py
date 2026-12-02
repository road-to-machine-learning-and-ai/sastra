"""Shared fixtures.

`db` gives each test a fresh, empty database and points the user, chat and
workspace repositories at it. By default that's a throwaway SQLite file; set
TEST_DATABASE_URL to run the same tests against a real Postgres, e.g.

    TEST_DATABASE_URL=postgresql+asyncpg://postgres:pw@localhost:5434/sastra_test pytest

WARNING: the tables in that database are dropped and recreated for every test —
never point it at a database whose data you care about.
"""
import asyncio
import os

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from database.models import Base


@pytest.fixture
def db(tmp_path, monkeypatch):
    url = os.environ.get("TEST_DATABASE_URL") or f"sqlite+aiosqlite:///{tmp_path / 'test.db'}"
    # NullPool: TestClient runs each request on its own event loop, and pooled
    # async connections can't move between loops.
    engine = create_async_engine(url, poolclass=NullPool)

    async def reset():
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)
            await conn.run_sync(Base.metadata.create_all)

    asyncio.run(reset())
    session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    from services.auth_service import user_repo
    from services.user_chat_store import user_chat_store
    from services.learning import lesson_store
    from services.workspace_store import workspace_repo
    from services.code_lab import code_projects, exercise_store
    monkeypatch.setattr(lesson_store, "_session_maker", session_maker)
    monkeypatch.setattr(user_repo, "_session_maker", session_maker)
    monkeypatch.setattr(user_chat_store, "_session_maker", session_maker)
    monkeypatch.setattr(workspace_repo, "_session_maker", session_maker)
    monkeypatch.setattr(code_projects, "_session_maker", session_maker)
    monkeypatch.setattr(exercise_store, "_session_maker", session_maker)

    yield session_maker, engine
    asyncio.run(engine.dispose())


@pytest.fixture(autouse=True)
def gemini_transcription_by_default(monkeypatch):
    """backend/.env may set TRANSCRIPTION_PROVIDER=coarena; tests use Gemini unless they opt in."""
    from config import settings

    monkeypatch.setattr(settings, "transcription_provider", "gemini")


@pytest.fixture
def quiet_telemetry(monkeypatch):
    """The request middleware logs every call; keep it off the real log file and DB."""
    from services.telemetry_service import telemetry_service

    async def _noop_async(**_):
        return None

    monkeypatch.setattr(telemetry_service, "record_activity", lambda **_: None)
    monkeypatch.setattr(telemetry_service, "record_activity_db", _noop_async)
