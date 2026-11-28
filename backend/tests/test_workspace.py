"""Files workspace (routes/workspace.py): folders, uploads, transcription, saves,
sanitising, export, AI helpers, ownership and guests.

Gemini is never called: transcribe_page and the helper client are replaced.
Uploads go to tmp_path, generated exports to tmp_path, the database is the
throwaway one from conftest.db.
"""
import asyncio
import io
import json
import time

import pytest
from fastapi.testclient import TestClient
from google.genai import errors as genai_errors
from PIL import Image
from pypdf import PdfReader, PdfWriter

import app as app_module
from config import settings
from services import auth_service, workspace_ai, workspace_files
from services.workspace_content import (
    content_to_markdown,
    convert_box,
    count_words,
    detect_script,
    sanitize_html,
)
from services.workspace_store import workspace_repo

API = "/api/workspace"

FOLDER_KEYS = {"id", "name", "file_count", "created_at", "updated_at"}
FILE_KEYS = {
    "id", "folder_id", "name", "mime_type", "size_bytes", "page_count", "status", "error",
    "progress", "version", "word_count", "created_at", "updated_at",
}
BLOCK_KEYS = {"id", "type", "html", "box", "script", "style"}
PAGE_KEYS = {"index", "width", "height", "blocks"}


# ---------------------------------------------------------------- fixtures

class FakeTranscriber:
    """Stands in for workspace_ai.transcribe_page."""

    def __init__(self):
        self.calls = []
        self.fail_with = None  # exception raised on every call
        self.fail_times = 0  # raise fail_with only this many times (0 = always)
        self.pages = None  # optional {page_no: raw blocks}

    async def __call__(self, part, page_no, page_total, model=None):
        self.calls.append({"part": part, "page_no": page_no, "page_total": page_total, "model": model})
        if self.fail_with is not None and (not self.fail_times or len(self.calls) <= self.fail_times):
            raise self.fail_with
        if self.pages and page_no in self.pages:
            return self.pages[page_no]
        return [
            {"type": "title", "text": f"ទំព័រ {page_no}", "box_2d": [50, 250, 100, 750]},
            {"type": "body", "text": "Hello <world> & friends\nsecond line", "box_2d": [120, 100, 300, 900]},
            {"type": "caption", "text": "រូបភាព Figure 1", "box_2d": [310, 100, 340, 400]},
        ]


@pytest.fixture
def client(monkeypatch, tmp_path, db, quiet_telemetry):
    monkeypatch.setattr(auth_service, "JWT_SECRET", "test-secret")
    monkeypatch.setattr(settings, "workspace_dir", str(tmp_path / "ws"))
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(app_module.limiter, "enabled", False)
    monkeypatch.setattr(workspace_ai, "RETRY_DELAY_SECONDS", 0)

    fake = FakeTranscriber()
    monkeypatch.setattr(workspace_ai, "transcribe_page", fake)

    # Exports write into tmp_path, never into data/generated_docs.
    from services import doc_generator as doc_module
    gen_dir = tmp_path / "generated"
    gen_dir.mkdir()
    monkeypatch.setattr(doc_module, "GENERATED_DOCS_DIR", gen_dir)
    monkeypatch.setattr(doc_module, "DOCS_META_FILE", gen_dir / "metadata.json")
    monkeypatch.setattr(doc_module, "CHROME_BIN", None)
    monkeypatch.setattr(doc_module.doc_generator, "_meta", {})

    c = TestClient(app_module.app)
    c.fake = fake
    c.ws_root = tmp_path / "ws"
    c.gen_dir = gen_dir
    return c


def _user(email):
    user = asyncio.run(auth_service.user_repo.create_user(email, email.split("@")[0], "password123"))
    token = auth_service.create_access_token({"sub": user["id"], "email": user["email"], "role": "member"})
    return user, {"Authorization": f"Bearer {token}"}


def _png(size=(400, 300), color="white") -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


def _pdf(pages: int) -> bytes:
    w = PdfWriter()
    for i in range(pages):
        w.add_blank_page(width=200 + i, height=300)
    buf = io.BytesIO()
    w.write(buf)
    return buf.getvalue()


def _folder(client, headers, name="Notes"):
    r = client.post(f"{API}/folders", json={"name": name}, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def _upload(client, headers, folder_id, data, filename="scan.png", content_type="image/png"):
    return client.post(
        f"{API}/folders/{folder_id}/files",
        files={"file": (filename, data, content_type)},
        headers=headers,
    )


def _ready_file(client, headers, folder_id, data=None, filename="scan.png", content_type="image/png"):
    r = _upload(client, headers, folder_id, data or _png(), filename, content_type)
    assert r.status_code == 200, r.text
    got = client.get(f"{API}/files/{r.json()['id']}", headers=headers).json()
    assert got["file"]["status"] == "ready", got["file"]
    return got


def test_generated_document_actions(client):
    from services.doc_generator import doc_generator

    alice, alice_headers = _user("generated-alice@example.com")
    _, bob_headers = _user("generated-bob@example.com")
    doc_id = "doc_actions"
    (client.gen_dir / f"{doc_id}.pdf").write_bytes(_pdf(1))
    doc_generator._meta[doc_id] = {
        "id": doc_id, "owner_id": alice["id"], "title": "Original",
        "filename": "Original.pdf", "format": "pdf", "created_at": 1,
        "size_formatted": "1 KB", "download_url": f"/api/documents/generated/{doc_id}",
    }

    assert client.patch(f"/api/documents/generated/{doc_id}", json={"title": "Renamed"}, headers=bob_headers).status_code == 404
    renamed = client.patch(f"/api/documents/generated/{doc_id}", json={"title": "Renamed"}, headers=alice_headers)
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["filename"] == "Renamed.pdf"

    assert client.post(f"/api/documents/generated/{doc_id}/edit", headers=bob_headers).status_code == 404
    opened = client.post(f"/api/documents/generated/{doc_id}/edit", headers=alice_headers)
    assert opened.status_code == 200, opened.text
    file_id = opened.json()["file_id"]
    assert client.get(f"{API}/files/{file_id}", headers=alice_headers).status_code == 200
    assert client.post(f"/api/documents/generated/{doc_id}/edit", headers=alice_headers).json()["file_id"] == file_id

    assert client.delete(f"/api/documents/generated/{doc_id}", headers=bob_headers).status_code == 404
    assert client.delete(f"/api/documents/generated/{doc_id}", headers=alice_headers).status_code == 200
    assert not (client.gen_dir / f"{doc_id}.pdf").exists()
    assert client.get(f"/api/documents/generated/{doc_id}/meta", headers=alice_headers).status_code == 404


# ---------------------------------------------------------------- folders

def test_folder_crud(client):
    _, h = _user("alice@example.com")
    assert client.get(f"{API}/folders", headers=h).json() == []

    a = _folder(client, h, "  Archive  ")
    assert set(a) == FOLDER_KEYS
    assert a["name"] == "Archive" and a["file_count"] == 0
    time.sleep(0.01)
    b = _folder(client, h, "ឯកសារ")

    folders = client.get(f"{API}/folders", headers=h).json()
    assert [f["id"] for f in folders] == [b["id"], a["id"]]  # newest first

    r = client.patch(f"{API}/folders/{a['id']}", json={"name": "Old papers"}, headers=h)
    assert r.status_code == 200 and r.json()["name"] == "Old papers"
    assert client.patch(f"{API}/folders/{a['id']}", json={"name": "   "}, headers=h).status_code == 422
    assert client.post(f"{API}/folders", json={"name": "x" * 121}, headers=h).status_code == 422

    _upload(client, h, a["id"], _png())
    counts = {f["id"]: f["file_count"] for f in client.get(f"{API}/folders", headers=h).json()}
    assert counts == {a["id"]: 1, b["id"]: 0}
    assert len(client.get(f"{API}/folders/{a['id']}/files", headers=h).json()) == 1

    assert client.delete(f"{API}/folders/{a['id']}", headers=h).json() == {"status": "ok"}
    assert client.delete(f"{API}/folders/{a['id']}", headers=h).status_code == 404
    assert client.get(f"{API}/folders/{a['id']}/files", headers=h).status_code == 404
    assert [f["id"] for f in client.get(f"{API}/folders", headers=h).json()] == [b["id"]]


def test_workspace_requires_sign_in(client):
    assert client.get(f"{API}/folders").status_code == 401
    assert client.post(f"{API}/ai/rewrite", json={"text": "hi"}).status_code == 401


# ---------------------------------------------------------------- upload + transcription

def test_png_upload_is_transcribed_into_positioned_blocks(client):
    user, h = _user("alice@example.com")
    folder = _folder(client, h)
    png = _png((400, 300))

    r = _upload(client, h, folder["id"], png, filename="C:\\fakepath\\scan.png")
    assert r.status_code == 200, r.text
    up = r.json()
    assert set(up) == FILE_KEYS
    assert up["status"] == "processing" and up["progress"] == {"done": 0, "total": 1}
    assert up["mime_type"] == "image/png" and up["page_count"] == 1 and up["size_bytes"] == len(png)
    assert up["name"] == "scan.png" and up["folder_id"] == folder["id"]
    assert up["version"] == 0 and up["error"] is None

    # The image itself went to the model, enhanced for OCR (upscaled + grayscale JPEG).
    assert len(client.fake.calls) == 1
    call = client.fake.calls[0]
    assert call["part"].mime_type == "image/jpeg"
    assert call["part"].data != png  # re-encoded by the OCR enhancement step
    assert (call["page_no"], call["page_total"]) == (1, 1)

    got = client.get(f"{API}/files/{up['id']}", headers=h).json()
    f, content = got["file"], got["content"]
    assert f["status"] == "ready" and f["version"] == 1 and f["progress"] is None and f["error"] is None
    assert f["word_count"] == count_words(content) == 2 + 6 + 3

    assert len(content["pages"]) == 1
    page = content["pages"][0]
    assert set(page) == PAGE_KEYS
    assert (page["index"], page["width"], page["height"]) == (0, 1200, 900)
    title, body, caption = page["blocks"]
    for b in page["blocks"]:
        assert set(b) == BLOCK_KEYS
    assert len({b["id"] for b in page["blocks"]}) == 3

    # box_2d [ymin, xmin, ymax, xmax] on 0..1000 -> [x, y, w, h] on 0..1
    assert title["box"] == [0.25, 0.05, 0.5, 0.05]
    assert body["box"] == [0.1, 0.12, 0.8, 0.18]
    assert title["type"] == "title" and title["script"] == "khmer"
    assert title["style"]["fontSize"] == 26 and title["style"]["fontWeight"] == 700
    assert title["style"]["align"] == "center"  # narrow and centred on the page
    assert body["html"] == "Hello &lt;world&gt; &amp; friends<br>second line"
    assert body["script"] == "latin" and body["style"]["align"] == "left"
    assert body["style"] == {"fontSize": 15, "fontWeight": 400, "italic": False, "lineHeight": 1.65, "align": "left"}
    assert caption["script"] == "mixed" and caption["style"]["italic"] is True

    # Original stored under <workspace>/<owner>/<file>/original.png and served back.
    stored = client.ws_root / user["id"] / up["id"] / "original.png"
    assert stored.read_bytes() == png
    orig = client.get(f"{API}/files/{up['id']}/original", headers=h)
    assert orig.status_code == 200 and orig.content == png
    assert orig.headers["content-type"] == "image/png"


def test_multipage_pdf_is_transcribed_page_by_page(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    client.fake.pages = {2: [{"type": "heading", "text": "Middle", "box_2d": [0, 0, 100, 1000]}], 3: []}

    r = _upload(client, h, folder["id"], _pdf(3), filename="report.pdf", content_type="application/pdf")
    assert r.status_code == 200, r.text
    assert r.json()["page_count"] == 3 and r.json()["progress"] == {"done": 0, "total": 3}

    # Each page went to the model as its own single-page PDF.
    calls = sorted(client.fake.calls, key=lambda c: c["page_no"])
    assert [c["page_no"] for c in calls] == [1, 2, 3]
    for i, c in enumerate(calls):
        assert c["part"].mime_type == "application/pdf" and c["page_total"] == 3
        reader = PdfReader(io.BytesIO(c["part"].data))
        assert len(reader.pages) == 1
        assert float(reader.pages[0].mediabox.width) == 200 + i

    got = client.get(f"{API}/files/{r.json()['id']}", headers=h).json()
    assert got["file"]["status"] == "ready" and got["file"]["page_count"] == 3
    pages = got["content"]["pages"]
    assert [p["index"] for p in pages] == [0, 1, 2]
    # PDF pages are sized in points (the crop box).
    assert [(p["width"], p["height"]) for p in pages] == [(200, 300), (201, 300), (202, 300)]
    assert [len(p["blocks"]) for p in pages] == [3, 1, 0]
    assert pages[1]["blocks"][0]["html"] == "Middle" and pages[1]["blocks"][0]["box"] == [0.0, 0.0, 1.0, 0.1]
    ids = [b["id"] for p in pages for b in p["blocks"]]
    assert len(ids) == len(set(ids))


@pytest.mark.parametrize("data,filename,content_type,status,needle", [
    (b"just some text, not a pdf", "fake.pdf", "application/pdf", 415, "Unsupported file type"),
    (b"GIF89a" + b"\x00" * 64, "anim.gif", "image/gif", 415, "Unsupported file type"),
    (b"", "empty.png", "image/png", 400, "empty"),
    (b"\x89PNG\r\n\x1a\n" + b"garbage" * 10, "broken.png", "image/png", 400, "could not be read"),
    (b"%PDF-1.7\n garbage", "broken.pdf", "application/pdf", 400, "could not be read"),
])
def test_rejected_uploads(client, data, filename, content_type, status, needle):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    r = _upload(client, h, folder["id"], data, filename, content_type)
    assert r.status_code == status, r.text
    assert needle in r.json()["detail"]
    assert client.get(f"{API}/folders/{folder['id']}/files", headers=h).json() == []
    assert not client.ws_root.exists() or not any(client.ws_root.rglob("original.*"))
    assert client.fake.calls == []


def test_upload_size_and_page_limits(client, monkeypatch):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)

    monkeypatch.setattr(settings, "max_document_mb", 1)
    too_big = b"\x89PNG\r\n\x1a\n" + b"\x00" * (1024 * 1024)
    r = _upload(client, h, folder["id"], too_big)
    assert r.status_code == 413 and "1 MB" in r.json()["detail"]

    monkeypatch.setattr(settings, "max_document_mb", 25)
    r = _upload(client, h, folder["id"], _pdf(31), "long.pdf", "application/pdf")
    assert r.status_code == 400 and "31 pages" in r.json()["detail"] and "30" in r.json()["detail"]
    assert _upload(client, h, folder["id"], _pdf(30), "ok.pdf", "application/pdf").status_code == 200

    # Type comes from the bytes, not the name or Content-Type.
    r = _upload(client, h, folder["id"], _png(), "photo.pdf", "application/pdf")
    assert r.status_code == 200 and r.json()["mime_type"] == "image/png"


def test_upload_into_missing_folder_is_404(client):
    _, h = _user("alice@example.com")
    assert _upload(client, h, "nope", _png()).status_code == 404


# ---------------------------------------------------------------- failures

def test_busy_ai_service_marks_file_failed_after_one_retry(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    client.fake.fail_with = genai_errors.ServerError(
        503, {"error": {"code": 503, "message": "The model is overloaded.", "status": "UNAVAILABLE"}}
    )
    fid = _upload(client, h, folder["id"], _png()).json()["id"]

    f = client.get(f"{API}/files/{fid}", headers=h).json()
    assert f["file"]["status"] == "failed"
    assert f["file"]["error"] == "Transcription failed: the AI service is busy, try again."
    assert f["file"]["progress"] is None and f["content"] is None
    assert len(client.fake.calls) == 2  # tried, retried once, gave up

    # A transient failure is retried and the file still succeeds.
    client.fake.calls.clear()
    client.fake.fail_times = 1
    r = client.post(f"{API}/files/{fid}/transcribe", headers=h)
    assert r.status_code == 200 and r.json()["status"] == "processing" and r.json()["error"] is None
    f = client.get(f"{API}/files/{fid}", headers=h).json()
    assert f["file"]["status"] == "ready" and f["file"]["version"] == 1
    assert len(client.fake.calls) == 2


def test_one_failing_pdf_page_fails_the_file(client, monkeypatch):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    calls = []

    async def bad_page(part, page_no, page_total, model=None):
        calls.append(page_no)
        if page_no == 2:
            raise workspace_ai.AIError("the AI returned an unreadable result for page 2.")
        return []

    monkeypatch.setattr(workspace_ai, "transcribe_page", bad_page)
    fid = _upload(client, h, folder["id"], _pdf(3), "doc.pdf", "application/pdf").json()["id"]
    f = client.get(f"{API}/files/{fid}", headers=h).json()["file"]
    assert f["status"] == "failed" and f["progress"] is None
    assert f["error"] == "Transcription failed: the AI returned an unreadable result for page 2."
    assert calls.count(2) == 2  # the failing page was retried once


def test_missing_api_key_fails_with_clear_message(client, monkeypatch):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    monkeypatch.setattr(settings, "gemini_api_key", "")
    fid = _upload(client, h, folder["id"], _png()).json()["id"]
    f = client.get(f"{API}/files/{fid}", headers=h).json()["file"]
    assert f["status"] == "failed" and f["error"] == "No GEMINI_API_KEY is configured."
    assert client.fake.calls == []


def test_unexpected_crash_never_leaves_file_processing(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    client.fake.fail_with = RuntimeError("boom")
    fid = _upload(client, h, folder["id"], _png()).json()["id"]
    f = client.get(f"{API}/files/{fid}", headers=h).json()["file"]
    assert f["status"] == "failed" and f["error"].startswith("Transcription failed:")
    assert "boom" not in f["error"]


def test_ai_errors_become_short_messages():
    bad_key = genai_errors.ClientError(400, {"error": {"code": 400, "message": "API key not valid. Please pass a valid API key.",
                                                       "status": "INVALID_ARGUMENT", "details": [{"reason": "API_KEY_INVALID"}]}})
    err = workspace_ai.describe_error(bad_key)
    assert err.message == "the Gemini API key was rejected." and not err.retryable
    quota = genai_errors.ClientError(429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED"}})
    assert workspace_ai.describe_error(quota).message == "the AI service is busy, try again."
    assert workspace_ai.describe_error(asyncio.TimeoutError()).message.startswith("the AI service took too long")


def test_parse_transcription_reports_bad_model_output():
    class Resp:
        prompt_feedback = None
        candidates = []

        def __init__(self, text):
            self.text = text

    page = workspace_ai.parse_transcription(
        Resp('{"paper_size": "A5", "orientation": "landscape", "blocks": [{"type": "body", "text": "x", "box_2d": [1,2,3,4]}]}'), 1
    )
    assert page["blocks"][0]["text"] == "x" and (page["paper_size"], page["orientation"]) == ("A5", "landscape")
    assert workspace_ai.parse_transcription(Resp('[]'), 1) == {"blocks": [], "paper_size": None, "orientation": None}
    odd = workspace_ai.parse_transcription(Resp('{"paper_size": "A9", "orientation": 3, "blocks": []}'), 1)
    assert (odd["paper_size"], odd["orientation"]) == (None, None)
    with pytest.raises(workspace_ai.AIError, match="unreadable result for page 4"):
        workspace_ai.parse_transcription(Resp("not json"), 4)
    with pytest.raises(workspace_ai.AIError, match="no result"):
        workspace_ai.parse_transcription(Resp(""), 1)


def test_retranscribe_while_running_does_not_start_a_second_job(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    fid = _ready_file(client, h, folder["id"])["file"]["id"]
    from sqlalchemy import update
    from database.models import WorkspaceFileDB

    async def set_processing():
        async with workspace_repo.session_maker() as s:
            await s.execute(update(WorkspaceFileDB).where(WorkspaceFileDB.id == fid).values(status="processing", updated_at=time.time()))
            await s.commit()

    asyncio.run(set_processing())
    calls = len(client.fake.calls)
    r = client.post(f"{API}/files/{fid}/transcribe", headers=h)
    assert r.status_code == 200 and r.json()["status"] == "processing"
    assert len(client.fake.calls) == calls

    # A restart marks interrupted jobs as failed rather than leaving them stuck.
    assert asyncio.run(workspace_repo.fail_interrupted()) == 1
    f = client.get(f"{API}/files/{fid}", headers=h).json()["file"]
    assert f["status"] == "failed" and "interrupted" in f["error"]


# ---------------------------------------------------------------- saving

def _block(bid, html, btype="body", box=None, script="latin", style=None):
    return {"id": bid, "type": btype, "html": html, "box": box, "script": script, "style": style or {}}


def test_save_content_bumps_version_and_rejects_stale_saves(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    got = _ready_file(client, h, folder["id"])
    fid, content = got["file"]["id"], got["content"]

    content["pages"][0]["blocks"].append(
        _block("bnew1", "one two <b>three</b>", style={"color": "#112233", "highlight": None, "fontSize": 18})
    )
    r = client.put(f"{API}/files/{fid}/content", json={"content": content, "base_version": 1}, headers=h)
    assert r.status_code == 200, r.text
    res = r.json()
    assert set(res) == {"version", "updated_at", "word_count"}
    assert res["version"] == 2 and res["word_count"] == 11 + 3

    stale = client.put(f"{API}/files/{fid}/content", json={"content": content, "base_version": 1}, headers=h)
    assert stale.status_code == 409 and "latest is 2" in stale.json()["detail"]

    got = client.get(f"{API}/files/{fid}", headers=h).json()
    assert got["file"]["version"] == 2 and got["file"]["updated_at"] == res["updated_at"]
    assert got["file"]["word_count"] == 14
    new = got["content"]["pages"][0]["blocks"][-1]
    assert new == _block("bnew1", "one two <b>three</b>", style={"color": "#112233", "highlight": None, "fontSize": 18})

    assert client.put(f"{API}/files/{fid}/content", json={"content": content, "base_version": 2}, headers=h).json()["version"] == 3


def test_saved_html_is_sanitised(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    fid = _ready_file(client, h, folder["id"])["file"]["id"]
    dirty = (
        '<p onclick="steal()">Hi <b>bold</b> <strong>s</strong> <i>i</i> <em>e</em> <u>u</u></p>'
        "<script>alert('x')</script>"
        '<span style="color: #ff0000; background-color: rgb(1, 2, 3)" onmouseover="x()">red</span>'
        '<span style="background-image: url(javascript:alert(1)); color: url(x)">plain</span>'
        '<a href="javascript:alert(1)">link</a><img src=x onerror="alert(1)">'
        "<br/>line<!-- comment --><style>body{}</style>&lt;kept&gt;"
    )
    content = {"pages": [{"index": 0, "width": 400, "height": 300, "blocks": [_block("b1", dirty)]}]}
    r = client.put(f"{API}/files/{fid}/content", json={"content": content, "base_version": 1}, headers=h)
    assert r.status_code == 200, r.text
    html = client.get(f"{API}/files/{fid}", headers=h).json()["content"]["pages"][0]["blocks"][0]["html"]
    assert html == (
        "Hi <b>bold</b> <strong>s</strong> <i>i</i> <em>e</em> <u>u</u>"
        '<span style="color: #ff0000; background-color: rgb(1, 2, 3)">red</span>'
        "plainlink<br>line&lt;kept&gt;"
    )
    for bad in ("script", "onclick", "onerror", "onmouseover", "url(", "javascript", "<a", "<img", "<p", "<style", "<!--"):
        assert bad not in html


def test_sanitizer_edge_cases():
    assert sanitize_html("<b><i>x</b>y") == "<b><i>x</i></b>y"
    assert sanitize_html("<b>open") == "<b>open</b>"
    assert sanitize_html("</i>stray") == "stray"
    assert sanitize_html("<SCRIPT>bad()</SCRIPT>ok") == "ok"
    assert sanitize_html('<span style="color:#abc">c</span>') == '<span style="color: #abc">c</span>'
    assert sanitize_html('<span style="color: red">named</span>') == "named"
    assert sanitize_html('<span>a</span><b>b</b>') == "a<b>b</b>"
    assert sanitize_html("<svg><script>x</script><text>t</text></svg>after") == "after"
    assert sanitize_html('<b class="x" style="color:#fff">b</b>') == "<b>b</b>"
    assert sanitize_html("a < b & c") == "a &lt; b &amp; c"
    assert sanitize_html("ខ្មែរ<br>") == "ខ្មែរ<br>"


@pytest.mark.parametrize("mutate", [
    lambda c: c.update(pages=[{"index": i, "width": None, "height": None, "blocks": []} for i in range(31)]),
    lambda c: c["pages"][0]["blocks"].append(_block("big", "x" * 20001)),
    lambda c: c["pages"][0]["blocks"].append(_block("bt", "x", btype="table")),
    lambda c: c["pages"][0]["blocks"].append(_block("bs", "x", script="thai")),
    lambda c: c["pages"][0]["blocks"].append(_block("bb", "x", box=[0.1, 0.2])),
    lambda c: c["pages"][0]["blocks"].append(_block("bad id!", "x")),
    lambda c: c["pages"][0]["blocks"].append(_block("bc", "x", style={"color": "url(x)"})),
    lambda c: c["pages"][0]["blocks"].append(_block("bf", "x", style={"fontFamily": "x;}</style>"})),
])
def test_invalid_content_is_rejected(client, mutate):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    got = _ready_file(client, h, folder["id"])
    content = got["content"]
    mutate(content)
    r = client.put(f"{API}/files/{got['file']['id']}/content", json={"content": content, "base_version": 1}, headers=h)
    assert r.status_code == 422, r.text
    assert client.get(f"{API}/files/{got['file']['id']}", headers=h).json()["file"]["version"] == 1


def test_save_while_transcribing_is_a_conflict(client):
    user, h = _user("alice@example.com")
    folder = _folder(client, h)
    got = _ready_file(client, h, folder["id"])
    fid = got["file"]["id"]
    assert asyncio.run(workspace_repo.restart_transcription(user["id"], fid, 900))["started"]
    r = client.put(f"{API}/files/{fid}/content", json={"content": got["content"], "base_version": 1}, headers=h)
    assert r.status_code == 409 and "transcribed" in r.json()["detail"]


# ---------------------------------------------------------------- rename / move

def test_rename_and_move(client):
    _, h = _user("alice@example.com")
    a, b = _folder(client, h, "A"), _folder(client, h, "B")
    fid = _upload(client, h, a["id"], _png()).json()["id"]

    r = client.patch(f"{API}/files/{fid}", json={"name": "  ប្រវត្តិ.png "}, headers=h)
    assert r.status_code == 200 and r.json()["name"] == "ប្រវត្តិ.png"
    r = client.patch(f"{API}/files/{fid}", json={"folder_id": b["id"]}, headers=h)
    assert r.status_code == 200 and r.json()["folder_id"] == b["id"]
    assert client.get(f"{API}/folders/{a['id']}/files", headers=h).json() == []
    assert [f["id"] for f in client.get(f"{API}/folders/{b['id']}/files", headers=h).json()] == [fid]
    assert client.patch(f"{API}/files/{fid}", json={"folder_id": "missing"}, headers=h).status_code == 404
    assert client.patch(f"{API}/files/{fid}", json={"name": ""}, headers=h).status_code == 422


# ---------------------------------------------------------------- export

def test_export_formats(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    got = _ready_file(client, h, folder["id"], filename="Field notes.png")
    fid = got["file"]["id"]

    for fmt in ("docx", "pdf", "md"):
        r = client.post(f"{API}/files/{fid}/export", json={"format": fmt}, headers=h)
        assert r.status_code == 200, r.text
        body = r.json()
        assert set(body) == {"download_url", "filename"}
        assert body["download_url"].startswith("/api/documents/generated/")
        assert body["filename"].endswith(f".{fmt}")
        # Generated documents belong to the user who exported them.
        dl = client.get(body["download_url"], headers=h)
        assert dl.status_code == 200 and len(dl.content) > 0

    md_files = list(client.gen_dir.glob("*.md"))
    assert len(md_files) == 1
    md = md_files[0].read_text(encoding="utf-8")
    assert "# ទំព័រ 1" in md
    assert "Hello \\<world\\> & friends  \nsecond line" in md
    assert "*រូបភាព Figure 1*" in md

    assert client.post(f"{API}/files/{fid}/export", json={"format": "odt"}, headers=h).status_code == 422


def test_export_without_text_is_a_conflict(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    client.fake.fail_with = RuntimeError("down")
    fid = _upload(client, h, folder["id"], _png()).json()["id"]
    assert client.post(f"{API}/files/{fid}/export", json={"format": "md"}, headers=h).status_code == 409


def test_markdown_conversion():
    content = {"pages": [{"blocks": [
        {"type": "title", "html": "Big<br>Title"},
        {"type": "heading", "html": "Section <i>one</i>"},
        {"type": "body", "html": "Plain <b>bold</b> and <em>it</em><br>next<span style=\"color: #f00\">red</span>"},
        {"type": "caption", "html": "A caption"},
        {"type": "list_item", "html": "1. first"},
        {"type": "body", "html": "  "},
    ]}]}
    md = content_to_markdown(content, "md")
    assert md == (
        "# Big Title\n\n## Section *one*\n\n"
        "Plain **bold** and *it*  \nnextred\n\n*A caption*\n\n- 1\\. first\n"
    )
    docx = content_to_markdown(content, "docx")
    assert "*A caption*" not in docx and "A caption" in docx and "**bold**" in docx
    # The HTML PDF engine never receives user text as markup.
    html_md = content_to_markdown({"pages": [{"blocks": [{"type": "body", "html": "&lt;script&gt;x&lt;/script&gt; [a](b)"}]}]}, "html_md")
    assert "<" not in html_md and "[" not in html_md


# ---------------------------------------------------------------- AI helpers

class _FakeModels:
    def __init__(self, reply="done", error=None):
        self.calls = []
        self.reply = reply
        self.error = error

    async def generate_content(self, model, contents, config):
        self.calls.append({"model": model, "contents": contents, "config": config})
        if self.error:
            raise self.error
        return type("Resp", (), {"text": self.reply})()


def _fake_client(monkeypatch, **kw):
    models = _FakeModels(**kw)
    client = type("C", (), {"aio": type("A", (), {"models": models})()})()
    monkeypatch.setattr(workspace_ai, "_client", lambda: client)
    return models


def test_rewrite_and_translate(client, monkeypatch):
    _, h = _user("alice@example.com")
    models = _fake_client(monkeypatch, reply="  សួស្តី ពិភពលោក  ")

    r = client.post(f"{API}/ai/rewrite", json={"text": "សួស្ដី ពិភពលោគ"}, headers=h)
    assert r.status_code == 200 and r.json() == {"text": "សួស្តី ពិភពលោក"}
    call = models.calls[-1]
    assert call["contents"] == "សួស្ដី ពិភពលោគ"
    assert workspace_ai.DEFAULT_REWRITE_INSTRUCTION in call["config"].system_instruction
    assert "same language" in call["config"].system_instruction

    client.post(f"{API}/ai/rewrite", json={"text": "hello", "instruction": "Make it formal"}, headers=h)
    assert "Make it formal" in models.calls[-1]["config"].system_instruction

    models.reply = "Hello world"
    r = client.post(f"{API}/ai/translate", json={"text": "សួស្តី ពិភពលោក", "target": "en"}, headers=h)
    assert r.status_code == 200 and r.json() == {"text": "Hello world"}
    assert "into English" in models.calls[-1]["config"].system_instruction
    client.post(f"{API}/ai/translate", json={"text": "hello", "target": "km"}, headers=h)
    assert "Khmer" in models.calls[-1]["config"].system_instruction

    assert client.post(f"{API}/ai/translate", json={"text": "x", "target": "de"}, headers=h).status_code == 422
    long = client.post(f"{API}/ai/rewrite", json={"text": "x" * 8001}, headers=h)
    assert long.status_code == 400 and "8000" in long.json()["detail"]
    assert client.post(f"{API}/ai/rewrite", json={"text": "   "}, headers=h).status_code == 400
    assert client.post(f"{API}/ai/rewrite", json={"text": "x", "instruction": "y" * 501}, headers=h).status_code == 400


def test_ai_helpers_report_missing_key_and_busy_service(client, monkeypatch):
    _, h = _user("alice@example.com")
    monkeypatch.setattr(settings, "gemini_api_key", "")
    r = client.post(f"{API}/ai/translate", json={"text": "hi", "target": "fr"}, headers=h)
    assert r.status_code == 503 and r.json()["detail"] == "No GEMINI_API_KEY is configured."

    _fake_client(monkeypatch, error=genai_errors.ClientError(429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED"}}))
    r = client.post(f"{API}/ai/rewrite", json={"text": "hi"}, headers=h)
    assert r.status_code == 503 and "busy" in r.json()["detail"]


# ---------------------------------------------------------------- ownership, deletion, guests

def test_other_users_get_404_everywhere(client):
    _, alice = _user("alice@example.com")
    _, bob = _user("bob@example.com")
    folder = _folder(client, alice)
    got = _ready_file(client, alice, folder["id"])
    fid = got["file"]["id"]
    bobs_folder = _folder(client, bob, "Bob's")

    assert client.get(f"{API}/folders", headers=bob).json() == [bobs_folder]
    checks = [
        client.patch(f"{API}/folders/{folder['id']}", json={"name": "mine"}, headers=bob),
        client.delete(f"{API}/folders/{folder['id']}", headers=bob),
        client.get(f"{API}/folders/{folder['id']}/files", headers=bob),
        _upload(client, bob, folder["id"], _png()),
        client.get(f"{API}/files/{fid}", headers=bob),
        client.get(f"{API}/files/{fid}/original", headers=bob),
        client.patch(f"{API}/files/{fid}", json={"name": "mine.png"}, headers=bob),
        client.patch(f"{API}/files/{fid}", json={"folder_id": bobs_folder["id"]}, headers=bob),
        client.put(f"{API}/files/{fid}/content", json={"content": got["content"], "base_version": 1}, headers=bob),
        client.post(f"{API}/files/{fid}/transcribe", headers=bob),
        client.post(f"{API}/files/{fid}/export", json={"format": "md"}, headers=bob),
        client.delete(f"{API}/files/{fid}", headers=bob),
    ]
    assert [r.status_code for r in checks] == [404] * len(checks)

    # Alice can't move her file into Bob's folder either.
    assert client.patch(f"{API}/files/{fid}", json={"folder_id": bobs_folder["id"]}, headers=alice).status_code == 404
    after = client.get(f"{API}/files/{fid}", headers=alice).json()
    assert after["file"] == {**got["file"], "updated_at": after["file"]["updated_at"]}
    assert after["file"]["version"] == 1 and after["file"]["folder_id"] == folder["id"]


def test_delete_removes_files_from_disk(client):
    user, h = _user("alice@example.com")
    folder = _folder(client, h)
    f1 = _upload(client, h, folder["id"], _png()).json()["id"]
    f2 = _upload(client, h, folder["id"], _pdf(2), "d.pdf", "application/pdf").json()["id"]
    owner_dir = client.ws_root / user["id"]
    assert (owner_dir / f1 / "original.png").exists() and (owner_dir / f2 / "original.pdf").exists()

    assert client.delete(f"{API}/files/{f1}", headers=h).json() == {"status": "ok"}
    assert not (owner_dir / f1).exists() and (owner_dir / f2).exists()
    assert client.get(f"{API}/files/{f1}", headers=h).status_code == 404

    assert client.delete(f"{API}/folders/{folder['id']}", headers=h).status_code == 200
    assert not owner_dir.exists()
    assert client.get(f"{API}/files/{f2}", headers=h).status_code == 404


def test_guest_can_use_the_workspace(client):
    token = client.post("/api/auth/guest").json()["access_token"]
    h = {"Authorization": f"Bearer {token}"}
    folder = _folder(client, h, "Guest folder")
    got = _ready_file(client, h, folder["id"])
    guest_dirs = [p.name for p in client.ws_root.iterdir()]
    assert len(guest_dirs) == 1 and guest_dirs[0].startswith("guest-")
    r = client.put(f"{API}/files/{got['file']['id']}/content", json={"content": got["content"], "base_version": 1}, headers=h)
    assert r.status_code == 200 and r.json()["version"] == 2


def test_storage_paths_stay_inside_the_workspace(client):
    root = client.ws_root
    assert workspace_files.storage_path_for("usr-abc", "f" * 32, "image/png") == f"usr-abc/{'f' * 32}/original.png"
    odd = workspace_files.storage_path_for("../../etc", "a1", "application/pdf")
    assert ".." not in odd and odd.endswith("/a1/original.pdf")
    with pytest.raises(ValueError):
        workspace_files.storage_path_for("usr", "../x", "image/png")
    for bad in ("../outside.txt", "/etc/passwd", "a/../../x", ""):
        with pytest.raises(ValueError):
            workspace_files.resolve_storage_path(bad)

    victim = root.parent / "victim"
    victim.mkdir()
    (victim / "keep.txt").write_text("x")
    workspace_files.delete_stored("../victim/keep.txt")
    workspace_files.delete_stored("usr-x")  # an owner dir, not a file dir
    assert (victim / "keep.txt").exists()


# ---------------------------------------------------------------- conversion helpers

def test_box_conversion_and_script_detection():
    assert convert_box([100, 200, 300, 700]) == [0.2, 0.1, 0.5, 0.2]
    assert convert_box([300, 700, 100, 200]) == [0.2, 0.1, 0.5, 0.2]  # swapped corners
    assert convert_box([-50, 0, 1200, 1000]) == [0.0, 0.0, 1.0, 1.0]  # clamped
    for bad in (None, [], [1, 2, 3], [1, 2, "3", 4], [1, 2, True, 4], [5, 5, 5, 9], [0, 0, float("nan"), 1]):
        assert convert_box(bad) is None

    assert detect_script("ព្រះរាជាណាចក្រកម្ពុជា") == "khmer"
    assert detect_script("Kingdom of Cambodia") == "latin"
    assert detect_script("កម្ពុជា Cambodia") == "mixed"
    assert detect_script("ព្រះរាជាណាចក្រកម្ពុជា (PDF)") == "khmer"
    assert detect_script("2024") == "khmer"  # no letters: the editor's default

    assert count_words({"pages": [{"blocks": [{"html": "ជាតិ សាសនា<br>ព្រះមហាក្សត្រ"}, {"html": "<b>two</b> words"}]}]}) == 5


# ---------------------------------------------------------------- model fallback

def _setup_models(monkeypatch, primary, fallback):
    monkeypatch.setattr(settings, "transcription_model", primary)
    monkeypatch.setattr(settings, "gemini_model", fallback)


def test_busy_transcription_model_falls_back_to_the_default_model(client, monkeypatch):
    _setup_models(monkeypatch, "gemini-strong", "gemini-light")
    fake = workspace_ai.transcribe_page
    fake.fail_with = workspace_ai.AIError("the AI service is busy, try again.")
    fake.fail_times = 1  # only the first call (on the strong model) fails
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    fid = _upload(client, h, folder["id"], _png(), "scan.png", "image/png").json()["id"]
    assert client.get(f"{API}/files/{fid}", headers=h).json()["file"]["status"] == "ready"
    assert [c["model"] for c in fake.calls] == ["gemini-strong", "gemini-light"]


def test_healthy_transcription_model_is_used_alone(client, monkeypatch):
    _setup_models(monkeypatch, "gemini-strong", "gemini-light")
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    _upload(client, h, folder["id"], _png(), "scan.png", "image/png")
    assert [c["model"] for c in workspace_ai.transcribe_page.calls] == ["gemini-strong"]


def test_unknown_transcription_model_still_transcribes(client, monkeypatch):
    _setup_models(monkeypatch, "gemini-typo", "gemini-light")
    fake = workspace_ai.transcribe_page
    fake.fail_with = workspace_ai.AIError("model not found", retryable=False)
    fake.fail_times = 1
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    fid = _upload(client, h, folder["id"], _png(), "scan.png", "image/png").json()["id"]
    assert client.get(f"{API}/files/{fid}", headers=h).json()["file"]["status"] == "ready"
    assert [c["model"] for c in fake.calls] == ["gemini-typo", "gemini-light"]


# ---------------------------------------------------------------- thumbnails

def test_image_thumbnail_is_small_webp_and_private(client):
    import io
    from PIL import Image

    _, alice = _user("alice@example.com")
    _, bob = _user("bob@example.com")
    folder = _folder(client, alice)
    fid = _upload(client, alice, folder["id"], _png(size=(1600, 900)), "scan.png", "image/png").json()["id"]
    r = client.get(f"{API}/files/{fid}/thumbnail", headers=alice)
    assert r.status_code == 200 and r.headers["content-type"] == "image/webp"
    w, h = Image.open(io.BytesIO(r.content)).size
    assert max(w, h) <= 320 and (w, h) == (320, 180)
    assert client.get(f"{API}/files/{fid}/thumbnail", headers=bob).status_code == 404  # not yours
    pdf_id = _upload(client, alice, folder["id"], _pdf(1), "doc.pdf", "application/pdf").json()["id"]
    assert client.get(f"{API}/files/{pdf_id}/thumbnail", headers=alice).status_code == 404  # icon instead



# ---------------------------------------------------------------- chat about a document

def test_chat_reads_the_whole_document_only_for_its_owner(client, monkeypatch):
    from routes import chat as chat_routes

    seen = []

    async def fake_ask(message, rag_context=None, **_):
        seen.append(rag_context)
        return {"answer": "summary", "model": "fake"}

    monkeypatch.setattr(chat_routes.provider_manager, "ask", fake_ask)
    owner, headers = _user("owner@example.com")
    _, stranger = _user("stranger@example.com")
    folder = _folder(client, headers)
    fid = _upload(client, headers, folder["id"], _png()).json()["id"]
    assert client.get(f"{API}/files/{fid}", headers=headers).json()["file"]["status"] == "ready"

    body = {"message": "Summarise the document", "workspace_file_ids": [fid]}
    assert client.post("/api/chat", json=body, headers=headers).status_code == 200
    assert "### Document: scan.png" in seen[-1]
    assert "ទំព័រ 1" in seen[-1] and "second line" in seen[-1]  # the whole document, as Markdown

    # Someone else naming the same file gets nothing from it.
    assert client.post("/api/chat", json=body, headers=stranger).status_code == 200
    assert seen[-1] is None

    # Ids are checked: no paths or other junk, at most five.
    assert client.post("/api/chat", json={"message": "x", "workspace_file_ids": ["../etc"]}, headers=headers).status_code == 422
    assert client.post("/api/chat", json={"message": "x", "workspace_file_ids": ["a"] * 6}, headers=headers).status_code == 422


def test_chat_stream_reports_only_real_processing_stages(monkeypatch):
    from routes import chat as chat_routes
    from models.schemas import ChatRequest
    from services.telemetry_service import telemetry_service

    async def fake_stream(*_args, **_kwargs):
        yield "Hello"

    async def fake_history(*_args):
        return []

    async def fake_record(**_kwargs):
        return None

    async def fake_workspace(ids, _user):
        return "Document text" if ids else ""

    monkeypatch.setattr(chat_routes.provider_manager, "ask_stream", fake_stream)
    monkeypatch.setattr(chat_routes.user_chat_store, "session_history", fake_history)
    monkeypatch.setattr(chat_routes.user_chat_store, "record_turn", fake_record)
    monkeypatch.setattr(chat_routes, "_workspace_context", fake_workspace)
    monkeypatch.setattr(chat_routes, "_visible_doc_ids", lambda _ids, _user: [])
    monkeypatch.setattr(telemetry_service, "record_activity", lambda **_kwargs: None)
    user = {"id": "test", "email": "stream@example.com", "role": "member"}

    async def frames(body):
        response = await chat_routes.chat_stream(ChatRequest(**body), user)
        chunks = [chunk async for chunk in response.body_iterator]
        return [json.loads(line[6:]) for line in "".join(chunks).splitlines() if line.startswith("data: ")]

    plain = asyncio.run(frames({"message": "Hello"}))
    assert [item["stage"] for item in plain if "stage" in item] == ["preparing", "generating"]
    assert any(item.get("content") == "Hello" for item in plain)

    document = asyncio.run(frames({"message": "Summarize", "workspace_file_ids": ["file-one"]}))
    assert [item["stage"] for item in document if "stage" in item] == ["preparing", "reading_document", "analyzing_document"]
    assert not any(item.get("stage") == "searching" for item in document)
