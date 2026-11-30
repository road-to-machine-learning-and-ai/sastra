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

    def save(title, content, **kwargs):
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


CV_DRAFT = (
    "## Contact\n\n- +855 12 345 678\n- dara@example.com\n\n## Skills\n\n- Python\n- React\n\n"
    + dg.TWO_COLUMN_MARKER
    + "\n\n# Sok Dara\n\nAI Engineer\n\n## Experience\n\n- Built a Khmer OCR pipeline at Example Co.\n"
)


def test_a_cv_in_two_columns_is_written_from_the_conversation(monkeypatch):
    seen = {}

    class Writer:
        async def ask(self, **kwargs):
            seen["message"] = kwargs["message"]
            return {"answer": CV_DRAFT}

    monkeypatch.setattr(creation.provider_factory, "get", lambda *args, **kwargs: Writer())

    def save(title, content, **kwargs):
        seen.update(title=title, content=content, **kwargs)
        return {"id": "doc_cv", "title": title, "format": "pdf", "filename": "cv.pdf", "size_formatted": "40 KB", "download_url": "/x"}

    monkeypatch.setattr(creation.doc_generator, "generate_pdf", save)
    context = "CONVERSATION SO FAR:\nUser: my name is Sok Dara, AI engineer, phone +855 12 345 678"
    asyncio.run(creation.create_from_prompt("generate cv as pdf, the page have layout left and right", context=context))
    message = seen["message"]
    # A CV is a form, not an essay; it is written from what the user said, in two columns.
    assert "no conclusion" in message.lower() and "complete document" not in message.lower()
    assert "Never invent facts" in message and "Sok Dara" in message
    assert dg.TWO_COLUMN_MARKER in message
    assert seen["layout"] == "two-column" and seen["plain"] is True
    assert seen["title"] == "Sok Dara"  # the main column's heading, not the sidebar's


def test_layout_words_in_khmer_and_english():
    for text in ("cv with a sidebar", "two-column resume", "ធ្វើប្រវត្តិរូបជាពីរជួរ", "page layout left and right", "ឆ្វេង និងស្ដាំ"):
        assert creation.TWO_COLUMN.search(text), text
    for text in ("a report on rice exports", "write the right answer"):
        assert not creation.TWO_COLUMN.search(text), text


def test_a_draft_without_the_column_marker_falls_back_to_one_column(monkeypatch):
    seen = {}

    class Writer:
        async def ask(self, **kwargs):
            return {"answer": "# Sok Dara\n\n## Skills\n\n- Python\n- React\n- Khmer and English\n" * 3}

    monkeypatch.setattr(creation.provider_factory, "get", lambda *args, **kwargs: Writer())
    monkeypatch.setattr(creation.doc_generator, "generate_pdf", lambda title, content, **kw: seen.update(kw) or {"id": "d"})
    asyncio.run(creation.create_from_prompt("my CV in two columns"))
    assert seen == {"layout": "standard", "plain": True}


def test_two_column_pdf_page(monkeypatch, tmp_path):
    html = dg.doc_generator._two_column_html("Sok Dara", CV_DRAFT + "\n<script>alert(1)</script>")
    assert '<div class="band">' in html and 'grid-template-columns: 34% 66%' in html
    side, main = html.split('<aside class="side">')[1].split('</aside><main class="main">')
    assert "dara@example.com" in side and "Experience" not in side
    assert "<h1>Sok Dara</h1>" in main and "Experience" in main
    assert "<script>" not in html and "Sastra AI Document" not in html
    assert "default-src 'none'" in html

    seen = {}
    monkeypatch.setattr(dg.subprocess, "run", lambda cmd, **_: seen.setdefault("html", open(cmd[-1], encoding="utf-8").read()))
    dg.doc_generator._generate_pdf_chrome(tmp_path / "a.pdf", "Letter", "# Letter\n\nDear Dara", "Sastra", "", plain=True)
    assert "Sastra AI Document" not in seen["html"] and 'content: "Sastra AI"' not in seen["html"]
    seen.clear()
    dg.doc_generator._generate_pdf_chrome(tmp_path / "b.pdf", "Report", "# Report\n\nText", "Sastra", "")
    assert "Sastra AI Document" in seen["html"]


def test_two_column_word_file(monkeypatch, tmp_path):
    import docx as docx_lib

    monkeypatch.setattr(dg, "GENERATED_DOCS_DIR", tmp_path)
    generator = dg.DocumentGenerator()
    monkeypatch.setattr(generator, "_record_meta", lambda *a: None)
    meta = generator.generate_docx("Sok Dara", CV_DRAFT, layout="two-column", plain=True)
    document = docx_lib.Document(str(tmp_path / f"{meta['id']}.docx"))
    assert len(document.tables) == 1
    side, main = document.tables[0].rows[0].cells
    assert "dara@example.com" in side.text and "Experience" not in side.text
    assert "Sok Dara" in main.text and "Example Co." in main.text
    assert 'w:fill="E8EEF5"' in side._tc.xml
    assert all("Authored by" not in p.text for p in document.paragraphs)
    # A branded report still gets its title and author line.
    meta = generator.generate_docx("Report", "# Report\n\nText")
    report = docx_lib.Document(str(tmp_path / f"{meta['id']}.docx"))
    assert any("Authored by" in p.text for p in report.paragraphs)
