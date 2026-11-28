"""Users and chats live in the database: accounts, session context, admin views,
the one-time import from the legacy JSON files, and CORS.
"""
import asyncio
import json

import pytest
from fastapi.testclient import TestClient

import app as app_module
from database import session as db_session
from routes import chat as chat_routes
from services import auth_service
from services.auth_service import user_repo
from services.user_chat_store import user_chat_store


@pytest.fixture
def client(monkeypatch, db, quiet_telemetry):
    monkeypatch.setattr(auth_service, "JWT_SECRET", "test-secret")
    return TestClient(app_module.app)


def _register(client, email, name="Tester", password="secret123"):
    r = client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
    assert r.status_code == 200, r.text
    body = r.json()
    return body["user"], {"Authorization": f"Bearer {body['access_token']}"}


def _make_admin(client):
    user, headers = _register(client, "admin@example.com", "Admin")
    asyncio.run(user_repo.update_user(user["id"], {"role": "admin"}))
    return headers


# ---------------------------------------------------------------- accounts

def test_register_login_and_profile_persist_in_database(client):
    user, headers = _register(client, "Sokha@Example.com", "Sokha")
    assert user["email"] == "sokha@example.com"

    stored = asyncio.run(user_repo.find_by_id(user["id"]))
    assert stored["email"] == "sokha@example.com"
    assert stored["password_hash"] != "secret123"

    assert client.post("/api/auth/login", json={"email": "sokha@example.com", "password": "secret123"}).status_code == 200
    assert client.post("/api/auth/login", json={"email": "sokha@example.com", "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/register", json={"name": "Again", "email": "sokha@example.com", "password": "secret123"}).status_code == 400

    r = client.patch("/api/auth/profile", json={"name": "Sokha Pich"}, headers=headers)
    assert r.status_code == 200
    assert asyncio.run(user_repo.find_by_id(user["id"]))["name"] == "Sokha Pich"


def test_login_by_display_name_only_when_unique(client):
    _register(client, "a@example.com", "Dara")
    assert client.post("/api/auth/login", json={"email": "Dara", "password": "secret123"}).status_code == 200
    _register(client, "b@example.com", "Dara")
    assert client.post("/api/auth/login", json={"email": "Dara", "password": "secret123"}).status_code == 401


# ---------------------------------------------------------------- chat context

def test_chat_context_comes_from_the_database_and_is_per_user(client, monkeypatch):
    seen_histories = []

    async def fake_ask(message, history=None, **_):
        seen_histories.append(list(history or []))
        return {"answer": f"echo: {message}", "model": "fake-model"}

    monkeypatch.setattr(chat_routes.provider_manager, "ask", fake_ask)
    _, alice = _register(client, "alice@example.com", "Alice")
    _, bob = _register(client, "bob@example.com", "Bob")

    first = client.post("/api/chat", json={"message": "hello"}, headers=alice).json()
    sid = first["session_id"]
    client.post("/api/chat", json={"message": "again", "session_id": sid}, headers=alice)
    # Bob reusing Alice's session id gets none of her context.
    client.post("/api/chat", json={"message": "peek", "session_id": sid}, headers=bob)

    assert seen_histories[0] == []
    assert seen_histories[1] == [
        {"role": "user", "content": "hello"},
        {"role": "assistant", "content": "echo: hello"},
    ]
    assert seen_histories[2] == []

    # Clearing stops the context but keeps the transcript for the admin portal.
    assert client.delete(f"/api/chat/{sid}", headers=alice).status_code == 200
    client.post("/api/chat", json={"message": "fresh", "session_id": sid}, headers=alice)
    assert seen_histories[3] == []
    assert len(asyncio.run(user_chat_store.get_user_chats("alice@example.com"))) == 3


def test_image_attachments_persist_and_restore(client, monkeypatch):
    async def fake_ask(message, history=None, **_):
        return {"answer": f"echo: {message}", "model": "fake-model"}

    monkeypatch.setattr(chat_routes.provider_manager, "ask", fake_ask)
    _, alice = _register(client, "alice@example.com", "Alice")

    img = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    r = client.post("/api/chat", json={"message": "look", "images": [img]}, headers=alice).json()
    sid = r["session_id"]

    # The transcript endpoint returns the image so the preview can be restored.
    msgs = client.get(f"/api/chat/{sid}/messages", headers=alice).json()["messages"]
    user_turns = [m for m in msgs if m["role"] == "user"]
    assert user_turns and user_turns[0]["images"] == [img]

    # Another user cannot read Alice's session images.
    _, bob = _register(client, "bob@example.com", "Bob")
    bob_msgs = client.get(f"/api/chat/{sid}/messages", headers=bob).json()["messages"]
    assert bob_msgs == []


def test_chat_summaries(db):
    async def scenario():
        await user_chat_store.record_turn("u@example.com", "q1", "a1", session_id="s", tokens_used=10)
        await user_chat_store.record_turn("u@example.com", "q2", "made it [DOCUMENT_GENERATED]", session_id="s", tokens_used=5)
        await user_chat_store.record_turn("other@example.com", "q", "a", session_id="t", tokens_used=1)
        return await user_chat_store.get_user_summary("U@example.com"), await user_chat_store.get_user_chats("u@example.com")

    summary, chats = asyncio.run(scenario())
    assert summary["total_queries"] == 2
    assert summary["total_tokens"] == 15
    assert summary["docs_count"] == 1
    assert [c["user_message"] for c in chats] == ["q2", "q1"]  # newest first


# ---------------------------------------------------------------- admin

def test_admin_user_management(client, monkeypatch):
    admin = _make_admin(client)
    member, member_h = _register(client, "member@example.com", "Member")
    asyncio.run(user_chat_store.record_turn("member@example.com", "hi", "hello", session_id="s"))

    users = {u["email"]: u for u in client.get("/api/admin/users", headers=admin).json()}
    assert users["member@example.com"]["total_queries"] == 1
    assert client.get("/api/admin/users", headers=member_h).status_code == 403
    admin_user = asyncio.run(user_repo.find_by_email("admin@example.com"))
    assert client.patch(f"/api/admin/users/{admin_user['id']}/role", json={"role": "member"}, headers=admin).status_code == 403
    assert client.patch(f"/api/admin/users/{admin_user['id']}/status", json={"status": "locked"}, headers=admin).status_code == 403
    assert client.delete(f"/api/admin/users/{admin_user['id']}", headers=admin).status_code == 403

    chats = client.get(f"/api/admin/users/{member['id']}/chats", headers=admin).json()
    assert chats["chats"][0]["user_message"] == "hi"

    assert client.patch(f"/api/admin/users/{member['id']}/role", json={"role": "superuser"}, headers=admin).status_code == 400
    assert client.patch(f"/api/admin/users/{member['id']}/status", json={"status": "locked"}, headers=admin).status_code == 200
    assert client.post("/api/auth/login", json={"email": "member@example.com", "password": "secret123"}).status_code == 403

    assert client.delete(f"/api/admin/users/{member['id']}", headers=admin).status_code == 200
    assert asyncio.run(user_repo.find_by_id(member["id"])) is None
    assert asyncio.run(user_chat_store.get_user_chats("member@example.com")) == []
    assert client.delete(f"/api/admin/users/{member['id']}", headers=admin).status_code == 404


def test_admin_telemetry_stats_counts_registered_users(client):
    admin = _make_admin(client)
    r = client.get("/api/admin/telemetry/stats", headers=admin)
    assert r.status_code == 200
    assert r.json()["active_users_count"] >= 1


# ---------------------------------------------------------------- JSON import

def test_legacy_json_is_imported_once_and_wins_conflicts(db, tmp_path, monkeypatch):
    session_maker, engine = db
    users_file = tmp_path / "users.json"
    chats_file = tmp_path / "user_chat_history.json"
    users_file.write_text(json.dumps({
        "old@example.com": {
            "id": "usr-old", "email": "Old@Example.com", "name": "Old", "role": "admin",
            "status": "locked", "password_hash": auth_service.hash_password("pw123456"), "created_at": 1.0,
        },
        "broken@example.com": {"email": "broken@example.com"},
    }))
    chats_file.write_text(json.dumps([
        {"id": "chat-1", "timestamp": 2.0, "user_email": "old@example.com", "session_id": "s1",
         "user_message": "q", "ai_response": "a", "provider": "gemini", "model": "m",
         "tokens_used": 3, "tool_calls": [], "has_document": False},
    ]))
    monkeypatch.setattr(db_session, "USERS_FILE", users_file)
    monkeypatch.setattr(db_session, "CHATS_FILE", chats_file)
    monkeypatch.setattr(db_session, "PROVIDERS_FILE", tmp_path / "missing.json")

    async def scenario():
        # A stale copy from the old startup migration, which JSON must overwrite.
        from database.models import UserDB
        async with session_maker() as s:
            s.add(UserDB(id="usr-old", email="old@example.com", name="Stale", role="member",
                         status="active", password_hash="x", created_at=1.0))
            await s.commit()

        await db_session.init_db(session_maker=session_maker, bind=engine)
        old = await user_repo.find_by_email("old@example.com")
        chats = await user_chat_store.get_user_chats("old@example.com")
        # Imported sessions don't come back as model context.
        history = await user_chat_store.session_history("s1", "old@example.com")

        # Deleting and restarting must not resurrect the user from JSON.
        await user_repo.delete_user("usr-old")
        await db_session.init_db(session_maker=session_maker, bind=engine)
        return old, chats, history, await user_repo.find_by_email("old@example.com")

    old, chats, history, after_restart = asyncio.run(scenario())
    assert (old["name"], old["role"], old["status"]) == ("Old", "admin", "locked")
    assert auth_service.verify_password("pw123456", old["password_hash"])
    assert [c["id"] for c in chats] == ["chat-1"]
    assert history == []
    assert after_restart is None


# ---------------------------------------------------------------- CORS

@pytest.mark.parametrize("origin,allowed", [
    ("http://localhost:5173", True),
    ("http://192.168.1.20:5173", True),
    ("https://attacker.vercel.app", False),
    ("https://anything.onrender.com", False),
    ("https://evil.example.com", False),
])
def test_cors_only_allows_configured_and_local_origins(client, origin, allowed):
    r = client.options("/api/auth/me", headers={
        "Origin": origin,
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization",
    })
    assert (r.headers.get("access-control-allow-origin") == origin) is allowed
    assert "access-control-allow-credentials" not in r.headers


def test_auto_reply_language_reaches_the_model_as_the_message_language(client, monkeypatch):
    seen = []

    async def fake_ask(message, response_language=None, **_):
        seen.append(response_language)
        return {"answer": "ok", "model": "fake"}

    monkeypatch.setattr(chat_routes.provider_manager, "ask", fake_ask)
    _, headers = _register(client, "lang@example.com", "Lang")
    for msg in ("what can you do for me?", "តើអ្នកអាចជួយអ្វីខ្លះ?"):
        client.post("/api/chat", json={"message": msg, "response_language": "auto"}, headers=headers)
    client.post("/api/chat", json={"message": "hello", "response_language": "km"}, headers=headers)
    assert seen == ["en", "km", "km"]
