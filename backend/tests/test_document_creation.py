"""Document drafting and Khmer PDF checks without a live model."""

import asyncio
import pytest
from fastapi import HTTPException

from services import document_creation as creation
from services import doc_generator as dg


def test_document_request_drafts_full_content_before_export(monkeypatch):
    seen = {}

    class Writer:
        async def ask(self, **kwargs):
            seen["request"] = kwargs
            return {"answer": "# Scientists\n\n## Galileo\n\n" + "A detailed account of the scientist's work. " * 25}

    monkeypatch.setattr(creation.provider_factory, "get", lambda *args, **kwargs: Writer())

    def save(title, content):
        seen["title"], seen["content"] = title, content
        return {"id": "doc_test", "title": title, "format": "pdf", "filename": "Scientists.pdf", "size_formatted": "2 KB", "download_url": "/api/documents/generated/doc_test"}

    monkeypatch.setattr(creation.doc_generator, "generate_pdf", save)
    meta = asyncio.run(creation.create_from_prompt("Tell the stories of famous scientists"))
    assert meta["title"] == "Scientists"
    assert "complete document" in seen["request"]["message"].lower()
    assert "## Galileo" in seen["content"]
    assert "Document ID: doc_test" in creation.document_block(meta)


def test_chrome_pdf_embeds_khmer_font(monkeypatch, tmp_path):
    seen = {}

    def fake_run(cmd, **_):
        seen["html"] = open(cmd[-1], encoding="utf-8").read()

    monkeypatch.setattr(dg.subprocess, "run", fake_run)
    dg.doc_generator._generate_pdf_chrome(tmp_path / "out.pdf", "ខ្មែរ", "# ខ្មែរ\n\nអត្ថបទ", "Sastra", "")
    assert 'font-family: "Sastra Khmer"' in seen["html"]
    assert "data:font/ttf;base64," in seen["html"]


def test_generated_docs_are_scoped_to_owner(monkeypatch):
    from services.request_context import current_user

    generator = dg.DocumentGenerator()
    monkeypatch.setattr(generator, "_save_meta", lambda: None)
    generator._meta = {}
    token = current_user.set({"id": "alice"})
    try:
        generator._record_meta("doc_a", {"id": "doc_a", "created_at": 1})
    finally:
        current_user.reset(token)
    assert [m["id"] for m in generator.list_documents("alice")] == ["doc_a"]
    assert generator.list_documents("bob") == []


def test_other_user_cannot_download_generated_document(monkeypatch, tmp_path):
    from routes.documents import download_generated_document

    monkeypatch.setattr(dg.doc_generator, "get_document", lambda _id: {"id": "doc_a", "owner_id": "alice", "filename": "report.pdf", "format": "pdf"})
    monkeypatch.setattr(dg.doc_generator, "get_document_path", lambda _id: tmp_path / "report.pdf")
    (tmp_path / "report.pdf").write_bytes(b"%PDF-test")
    with pytest.raises(HTTPException) as error:
        asyncio.run(download_generated_document("doc_a", {"id": "bob", "role": "user"}))
    assert error.value.status_code == 404
