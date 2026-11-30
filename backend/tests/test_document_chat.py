"""Chatting about attached Files documents: the document must reach the model, whatever the wording."""

import asyncio

import pytest

from services import document_creation
from services.chat_service import chat_service

DOC = "### Document: report.pdf\n\nSection 1. Growth averaged 7% a year.\n\nSection 7. Conclusion."


class RecordingProvider:
    """Stands in for the model; remembers what it was asked."""

    def __init__(self):
        self.calls = []

    async def ask_stream(self, **kwargs):
        self.calls.append(kwargs)
        yield "summary from the document"

    async def ask(self, **kwargs):
        self.calls.append(kwargs)
        return {"answer": "answer from the document", "model": "fake", "tokens_used": 0, "tool_calls": []}


@pytest.fixture
def provider(monkeypatch):
    fake = RecordingProvider()
    monkeypatch.setattr(chat_service.providers, "get", lambda *a, **k: fake)
    monkeypatch.setattr(chat_service, "build_grounding_context", lambda message: "")

    async def no_news(message, **_):
        return ""

    monkeypatch.setattr(chat_service, "build_news_context", no_news)
    return fake


def _stream(**kwargs) -> str:
    async def collect():
        return "".join([chunk async for chunk in chat_service.execute_stream(**kwargs)])

    return asyncio.run(collect())


def test_write_a_summary_of_an_attached_document_answers_from_it(provider, monkeypatch):
    async def must_not_draft(*args, **kwargs):
        raise AssertionError("drafted a new file instead of reading the attached document")

    monkeypatch.setattr(document_creation, "create_from_prompt", must_not_draft)
    # "write … document" looks like a request to create a file; with a document attached it's a question about it.
    for message in ("Write a summary of this document", "សរសេរសេចក្តីសង្ខេបនៃឯកសារនេះ", "make a short summary of this pdf"):
        provider.calls.clear()
        answer = _stream(message=message, rag_context=DOC)
        assert answer == "summary from the document"
        assert DOC in provider.calls[0]["rag_context"]


def test_without_an_attachment_a_document_request_still_drafts_a_file(provider, monkeypatch):
    async def draft(prompt, **kwargs):
        return {"id": "doc_1", "title": "Fintech", "format": "pdf"}

    monkeypatch.setattr(document_creation, "create_from_prompt", draft)
    monkeypatch.setattr(document_creation, "document_block", lambda meta: "[card]")
    answer = _stream(message="generate a pdf report about fintech in Cambodia")
    assert "PDF document is ready" in answer
    assert provider.calls == []


def test_search_mode_keeps_the_attached_document(provider):
    answer = _stream(message="What does section 7 say?", mode="search", rag_context=DOC)
    assert answer == "answer from the document"
    assert DOC in provider.calls[0]["rag_context"]


def test_attached_documents_come_with_summary_guidance(monkeypatch):
    from routes import chat as chat_routes
    from services.workspace_store import workspace_repo

    content = {"pages": [{"index": 0, "blocks": [
        {"id": "b1", "type": "body", "html": "Growth averaged 7% a year.", "box": None, "script": "latin", "style": {}},
    ]}]}

    async def get_file(owner_id, file_id):
        return {"file": {"name": "report.pdf", "status": "ready"}, "content": content}

    monkeypatch.setattr(workspace_repo, "get_file", get_file)
    ctx = asyncio.run(chat_routes._workspace_context(["f1"], {"id": "u1"}))
    text = ctx.text
    assert ctx.attached_names == ()  # attached earlier, not with this message
    assert text.startswith("ATTACHED DOCUMENTS")
    assert "every major section" in text and "no letter-style sign-off" in text
    assert "isn't about them" in text  # follow-ups on other topics are answered normally
    assert "### Document attached earlier in this conversation: report.pdf" in text
    assert "Growth averaged 7% a year." in text
    # Nothing attached (or nothing readable) means no guidance either.
    assert asyncio.run(chat_routes._workspace_context([], {"id": "u1"})).text == ""


def test_a_document_sent_with_this_message_is_what_a_short_request_means(monkeypatch):
    """A bare "summarise" sent with a document is about it, not the conversation's earlier topic."""
    from routes import chat as chat_routes
    from services.workspace_store import workspace_repo

    names = {"new": "report.pdf", "old": "notes.pdf"}

    async def get_file(owner_id, file_id):
        block = {"id": "b", "type": "body", "html": f"Text of {names[file_id]}", "box": None, "script": "latin", "style": {}}
        return {"file": {"name": names[file_id], "status": "ready"}, "content": {"pages": [{"index": 0, "blocks": [block]}]}}

    monkeypatch.setattr(workspace_repo, "get_file", get_file)
    ctx = asyncio.run(chat_routes._workspace_context(["old", "new"], {"id": "u1"}, ["new"]))
    text = ctx.text
    assert ctx.attached_names == ("report.pdf",)
    assert chat_routes._attachment_note(ctx.attached_names) == "[Attached to this message: «report.pdf»]"
    assert chat_routes._attachment_note(()) is None
    assert text.startswith("THE USER ATTACHED «report.pdf» TO THEIR LATEST MESSAGE.")
    assert '"summarise"' in text and "not for an earlier topic" in text
    # This message's document comes first; the earlier one is still there, labelled as earlier.
    assert text.index("latest message: report.pdf") < text.index("earlier in this conversation: notes.pdf")


def test_the_model_is_told_what_came_with_the_message_but_intent_checks_are_not(provider, monkeypatch):
    from services import chat_service as chat_module

    async def no_images(*args, **kwargs):
        raise AssertionError("a file name turned the request into image generation")

    monkeypatch.setattr(chat_module.image_service, "generate_image", no_images)
    note = "[Attached to this message: «photo of angkor.jpg»]"
    # "make … photo" would read as an image request if the note reached the intent checks.
    answer = _stream(message="make it shorter", rag_context=DOC, attachment_note=note)
    assert answer == "summary from the document"
    assert provider.calls[0]["message"] == f"make it shorter\n\n{note}"


def test_follow_ups_from_the_web_app_and_older_clients_are_told_apart():
    from models.schemas import ChatRequest
    from routes.chat import _attached_now

    # The web app always says which documents came with the message — none, for a follow-up.
    assert _attached_now(ChatRequest(message="and section 7?", workspace_file_ids=["f1"], attached_file_ids=[])) == []
    assert _attached_now(ChatRequest(message="sumarize", workspace_file_ids=["f1"], attached_file_ids=["f1"])) == ["f1"]
    # Older clients don't send the field: the documents they list belong to this message.
    assert _attached_now(ChatRequest(message="sumarize", workspace_file_ids=["f1"])) == ["f1"]


def test_long_documents_keep_the_relevant_parts():
    from services.document_fit import fit_document

    filler = [f"Section {i}: routine administrative text about meetings and schedules." * 8 for i in range(200)]
    filler[150] = "Section 150: The budget for rural roads is 4.2 million dollars in Kampot province." * 3
    doc = "Annual Report of the Ministry\n\n" + "\n\n".join(filler)
    short, trimmed = fit_document("A short document.", 10_000, "anything")
    assert short == "A short document." and not trimmed

    text, trimmed = fit_document(doc, 20_000, "What is the budget for rural roads in Kampot?")
    assert trimmed and len(text) <= 20_000
    assert text.startswith("Annual Report")  # the opening is always kept
    assert "4.2 million" in text  # the relevant section from late in the document is included
    assert "[…]" in text

    # "Summarise" has no specific terms: the picks cover the whole document, not just the start.
    text, _ = fit_document(doc, 20_000, "Summarise this document")
    assert "Section 190" in text or "Section 195" in text or "Section 199" in text

    # Khmer questions match Khmer sections.
    km = "របាយការណ៍\n\n" + "\n\n".join(["ការប្រជុំប្រចាំខែ និងកាលវិភាគការងារ។" * 40] * 60 + ["ថវិកាសម្រាប់ផ្លូវជនបទ នៅខេត្តកំពត។" * 5])
    text, trimmed = fit_document(km, 8_000, "តើថវិកាសម្រាប់ផ្លូវជនបទមានប៉ុន្មាន?")
    assert trimmed and "ផ្លូវជនបទ" in text


def test_asking_for_a_file_with_a_document_attached_makes_one_from_the_conversation(provider, monkeypatch):
    """The CV request in a chat that had a PDF attached earlier: it must become a file, written from
    the details given in the conversation, not a chat reply saying files can't be made."""
    seen = {}

    async def draft(prompt, **kwargs):
        seen.update(prompt=prompt, **kwargs)
        return {"id": "doc_cv", "title": "Sok Dara", "format": "pdf"}

    monkeypatch.setattr(document_creation, "create_from_prompt", draft)
    monkeypatch.setattr(document_creation, "document_block", lambda meta: "[card]")
    history = [
        {"role": "user", "content": "please make a CV from my details: Sok Dara, AI engineer"},
        {"role": "assistant", "content": "**Sok Dara** · AI Engineer · Python, React"},
    ]
    answer = _stream(message="generate cv as pdf, the page have layout left and right", rag_context=DOC, history=history)
    assert "PDF document is ready" in answer and provider.calls == []
    assert seen["format"] == "pdf"
    assert "Sok Dara" in seen["context"] and "Python, React" in seen["context"]
    assert "Growth averaged 7%" in seen["context"]  # the attached document is there too


def test_which_requests_make_a_file():
    wants = chat_service.wants_file
    assert wants("generate cv as pdf, the page have layout left and right", "chat", DOC)
    assert wants("export this summary to a Word document", "chat", DOC)
    assert wants("សូមបង្កើតប្រវត្តិរូបជា PDF", "chat", DOC)
    assert wants("generate a pdf report about fintech in Cambodia", "chat", None)
    # About the attached document, not a new file.
    assert not wants("make a short summary of this pdf", "chat", DOC)
    assert not wants("Write a summary of this document", "chat", DOC)
    assert not wants("what is a pdf?", "chat", None)
