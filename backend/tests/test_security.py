"""Security boundaries: auth on chat/document routes, per-user document access,
per-visitor guest identities, SSRF protection, image prompt filtering, /metrics.

Everything here runs against temporary stores (see conftest.db) — real data is never touched.
"""
import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient

import app as app_module
from config import settings
from routes import documents as documents_routes
from services import auth_service, tools
from services.image_service import is_blocked_image_prompt
from services.rag_store import RagStore
from services.request_context import current_user
from services.url_guard import BlockedURLError, assert_public_url, safe_client


@pytest.fixture
def client(monkeypatch, tmp_path, db, quiet_telemetry):
    monkeypatch.setattr(auth_service, "JWT_SECRET", "test-secret")

    store = RagStore(root=tmp_path / "rag")
    store.root.mkdir()
    monkeypatch.setattr(documents_routes, "rag_store", store)
    monkeypatch.setattr(tools, "rag_store", store)

    c = TestClient(app_module.app)
    c.store = store
    return c


def _user_token(email, role="member", status="active"):
    user = asyncio.run(auth_service.user_repo.create_user(email, email.split("@")[0], "password123", role=role, status=status))
    token = auth_service.create_access_token({"sub": user["id"], "email": user["email"], "role": role})
    return user, {"Authorization": f"Bearer {token}"}


def _add_doc(store, doc_id, owner_id):
    d = store.root / doc_id
    d.mkdir()
    meta = {
        "id": doc_id, "name": doc_id, "source_type": "text", "size_bytes": 1,
        "chunks": 0, "created_at": "2026-01-01T00:00:00+00:00",
        "metadata": {"owner_id": owner_id} if owner_id else {},
    }
    (d / "meta.json").write_text(json.dumps(meta))


# ---------------------------------------------------------------- auth required

@pytest.mark.parametrize("method,path,body", [
    ("post", "/api/chat", {"message": "hi"}),
    ("post", "/api/chat/stream", {"message": "hi"}),
    ("post", "/api/ask", {"question": "hi"}),
    ("post", "/api/tts", {"text": "hi"}),
    ("get", "/api/documents", None),
    ("post", "/api/documents/text", {"name": "x", "text": "y"}),
    ("post", "/api/documents/url", {"url": "https://example.com"}),
    ("post", "/api/documents/generate", {"title": "xx", "content": "y"}),
    ("delete", "/api/documents/abc", None),
])
def test_endpoints_reject_anonymous_requests(client, method, path, body):
    kwargs = {"json": body} if body is not None else {}
    assert getattr(client, method)(path, **kwargs).status_code == 401


def test_locked_account_is_rejected_even_with_valid_token(client):
    _, headers = _user_token("locked@example.com", status="locked")
    assert client.get("/api/documents", headers=headers).status_code == 403


# ---------------------------------------------------------------- guests

def test_each_guest_gets_a_separate_identity(client):
    a = client.post("/api/auth/guest").json()
    b = client.post("/api/auth/guest").json()
    assert a["user"]["id"] != b["user"]["id"]
    assert a["user"]["role"] == "guest"

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {a['access_token']}"})
    assert me.status_code == 200
    assert me.json()["id"] == a["user"]["id"]
    # No shared demo account is created behind the scenes.
    assert asyncio.run(auth_service.user_repo.list_all()) == []


def test_guest_cannot_edit_profile(client):
    token = client.post("/api/auth/guest").json()["access_token"]
    r = client.patch("/api/auth/profile", json={"name": "Someone"}, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403


def test_forged_guest_token_is_rejected(client):
    from services.auth_service import _b64_encode
    payload = _b64_encode(json.dumps({"sub": "guest-x", "role": "guest", "exp": 9999999999}).encode())
    forged = f"eyJhbGciOiJIUzI1NiJ9.{payload}.bad-signature"
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


# ---------------------------------------------------------------- documents

def test_documents_are_private_to_their_owner(client):
    alice, alice_h = _user_token("alice@example.com")
    bob, bob_h = _user_token("bob@example.com")
    _, admin_h = _user_token("admin@example.com", role="admin")
    _add_doc(client.store, "doc_alice", alice["id"])
    _add_doc(client.store, "doc_bob", bob["id"])
    _add_doc(client.store, "doc_legacy", None)

    ids = lambda h: {d["id"] for d in client.get("/api/documents", headers=h).json()["documents"]}
    assert ids(alice_h) == {"doc_alice"}
    assert ids(admin_h) == {"doc_alice", "doc_bob", "doc_legacy"}

    assert client.get("/api/documents/doc_bob", headers=alice_h).status_code == 404
    assert client.delete("/api/documents/doc_bob", headers=alice_h).status_code == 404
    assert (client.store.root / "doc_bob").exists()
    assert client.delete("/api/documents/doc_alice", headers=alice_h).status_code == 200


def test_rag_query_tool_only_searches_the_current_users_documents(client, monkeypatch):
    alice, _ = _user_token("alice@example.com")
    bob, _ = _user_token("bob@example.com")
    _add_doc(client.store, "doc_alice", alice["id"])
    _add_doc(client.store, "doc_bob", bob["id"])

    searched = []
    monkeypatch.setattr(client.store, "search", lambda ids, q: searched.append(list(ids)) or [])

    token = current_user.set(alice)
    try:
        tools.rag_query("anything")
        tools.rag_query("anything", document_ids=["doc_bob"])
    finally:
        current_user.reset(token)
    assert searched == [["doc_alice"]]  # second call had nothing visible to search


# ---------------------------------------------------------------- SSRF

@pytest.mark.parametrize("url", [
    "http://127.0.0.1/",
    "http://localhost:8001/api/admin/users",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/",
    "http://192.168.1.1/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "file:///etc/passwd",
    "ftp://1.1.1.1/",
])
def test_url_guard_blocks_internal_targets(url):
    with pytest.raises(BlockedURLError):
        assert_public_url(url)


def test_url_guard_allows_public_ip():
    assert_public_url("https://1.1.1.1/")


def test_safe_client_blocks_redirect_to_internal_address():
    def handler(request):
        return httpx.Response(302, headers={"Location": "http://127.0.0.1:8001/api/admin/users"})

    with safe_client(transport=httpx.MockTransport(handler), follow_redirects=True) as c:
        with pytest.raises(BlockedURLError):
            c.get("http://1.1.1.1/")


# ---------------------------------------------------------------- image prompts

@pytest.mark.parametrize("prompt", [
    "girl no cloths", "take out thaire cloths", "remove her clothes", "a naked man", "nsfw art",
])
def test_sexual_image_prompts_are_blocked(prompt):
    assert is_blocked_image_prompt(prompt)


@pytest.mark.parametrize("prompt", [
    "A beautiful Angkor Wat at sunrise", "khmer king man", "traditional Khmer clothing market",
])
def test_normal_image_prompts_are_allowed(prompt):
    assert not is_blocked_image_prompt(prompt)


# ---------------------------------------------------------------- /metrics

def test_metrics_endpoint_works_and_honours_token(client, monkeypatch):
    monkeypatch.setattr(settings, "metrics_token", "")
    assert client.get("/metrics").status_code == 200

    monkeypatch.setattr(settings, "metrics_token", "s3cret")
    assert client.get("/metrics").status_code == 401
    assert client.get("/metrics", headers={"Authorization": "Bearer s3cret"}).status_code == 200


# ---------------------------------------------------------------- JWT secret

def test_missing_jwt_secret_is_generated_once_and_reused(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "jwt_secret", "")
    monkeypatch.delenv("JWT_SECRET", raising=False)
    secret_file = tmp_path / ".jwt_secret"
    monkeypatch.setattr(auth_service, "JWT_SECRET_FILE", secret_file)

    first = auth_service._load_jwt_secret()
    assert len(first) == 64
    assert secret_file.stat().st_mode & 0o777 == 0o600
    assert auth_service._load_jwt_secret() == first  # survives a restart

    monkeypatch.setattr(settings, "jwt_secret", "from-env")
    assert auth_service._load_jwt_secret() == "from-env"


# ---------------------------------------------------------------- image service limits

class _Refused(Exception):
    def __init__(self, code, body=b""):
        super().__init__(f"HTTP Error {code}")
        self.code = code
        self._body = body

    def read(self):
        return self._body


@pytest.fixture
def images(monkeypatch, tmp_path):
    from services import image_service as module

    monkeypatch.setattr(module, "_free_at", 0.0)
    monkeypatch.setattr(module, "GENERATED_DIR", tmp_path)
    monkeypatch.setattr(module.settings, "pollinations_api_key", "")
    monkeypatch.setattr(module.image_service, "api_key", "")  # no Gemini prompt expansion
    calls = []

    def respond(result):
        def fake(req, timeout):
            calls.append(req)
            if isinstance(result, Exception):
                raise result
            return result
        monkeypatch.setattr(module, "_download", fake)

    return module, calls, respond


def test_the_free_image_limit_is_a_plain_message_not_an_http_error(images):
    import asyncio

    module, calls, respond = images
    respond(_Refused(402, b'{"error":{"code":"FREE_LIMIT","message":"Free limit reached: 1 image every 45 seconds per IP. Retry after 42s"}}'))
    res = asyncio.run(module.image_service.generate_image("a lotus flower", language="km"))
    assert res["success"] is False and res["error"] == "free_limit"
    assert "HTTP" not in res["markdown"] and "Payment" not in res["markdown"]
    assert "៤២" in res["markdown"]  # the wait, in Khmer digits
    assert len(calls) == 1  # the other engines share the limit: not tried

    # While waiting, nothing is sent; the message says how long is left.
    res = asyncio.run(module.image_service.generate_image("a lotus flower", language="en"))
    assert res["error"] == "free_limit" and "try again in about" in res["markdown"]
    assert len(calls) == 1


def test_an_unavailable_image_service_is_explained_in_the_reply_language(images):
    import asyncio

    module, calls, respond = images
    respond(_Refused(503))
    res = asyncio.run(module.image_service.generate_image("a lotus flower", language="en"))
    assert res["error"] == "unavailable"
    assert res["markdown"].startswith("❌ The picture couldn't be made right now")
    assert "503" not in res["markdown"]
    assert len(calls) == 1  # without a key, one request per picture, to the free endpoint
    assert calls[0].full_url.startswith("https://image.pollinations.ai/prompt/")
    assert calls[0].get_header("Authorization") is None


def test_an_api_key_is_sent_and_lets_every_engine_be_tried(images, monkeypatch):
    import asyncio

    module, calls, respond = images
    monkeypatch.setattr(module.settings, "pollinations_api_key", "pk_test")
    respond(_Refused(503))
    asyncio.run(module.image_service.generate_image("a lotus flower", language="en"))
    # Pollinations' current API with the key; Flux, then Flux Schnell.
    assert [req.full_url.split("model=")[-1] for req in calls] == ["flux", "black-forest-labs%2Fflux.1-schnell"]
    assert all(req.full_url.startswith("https://gen.pollinations.ai/image/") for req in calls)
    assert all(req.get_header("Authorization") == "Bearer pk_test" for req in calls)

    respond(b"\x89PNG" + b"0" * 64)
    res = asyncio.run(module.image_service.generate_image("a lotus flower", language="en"))
    assert res["success"] is True and module._free_at == 0.0  # no free-tier wait with a key

