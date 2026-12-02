"""Files transcription through Coarena (TRANSCRIPTION_PROVIDER=coarena): an OpenAI-compatible API that reads
images only, so PDF pages are drawn as images first."""
import asyncio
import base64
import io
import json

import httpx
import pytest
from PIL import Image
from pypdf import PdfReader, PdfWriter

from config import settings
from services import workspace_ai, workspace_files
from services.workspace_files import PagePart

PAGE = {"paper_size": "A4", "orientation": "portrait", "blocks": [
    {"type": "title", "text": "សេចក្តីចម្លងសំបុត្របញ្ជាក់កំណើត", "rows": [], "uncertain": [], "align": "center",
     "font_size": 16, "bold": True, "box_2d": [150, 200, 190, 800]},
]}


@pytest.fixture
def coarena(monkeypatch):
    """Transcription through Coarena, with every request answered by `coarena.reply(request)`."""
    monkeypatch.setattr(settings, "transcription_provider", "coarena")
    monkeypatch.setattr(settings, "coarena_api_key", "test-coarena-key")
    monkeypatch.setattr(settings, "coarena_base_url", "https://coarena.test/api/v1")
    monkeypatch.setattr(settings, "coarena_model", "gemini-3-8-flash")
    monkeypatch.setattr(settings, "coarena_transcription_model", "")

    class Coarena:
        requests = []

        @staticmethod
        def reply(request):
            return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(PAGE)}}]})

    def handler(request):
        Coarena.requests.append(request)
        return Coarena.reply(request)

    monkeypatch.setattr(workspace_ai, "_coarena_http", lambda: httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    return Coarena


def _jpeg() -> PagePart:
    buf = io.BytesIO()
    Image.new("RGB", (800, 1100), "white").save(buf, "JPEG")
    return PagePart(buf.getvalue(), "image/jpeg", 800, 1100)


def _pdf_page(rotate: int = 0) -> PagePart:
    buf = io.BytesIO()
    img = Image.new("RGB", (600, 800), "white")
    img.paste((0, 0, 0), (0, 0, 600, 100))  # a black bar along the top
    img.save(buf, "PDF", resolution=72)
    writer = PdfWriter()
    writer.add_page(PdfReader(io.BytesIO(buf.getvalue())).pages[0])
    if rotate:
        writer.pages[0].rotate(rotate)
    out = io.BytesIO()
    writer.write(out)
    return workspace_files.split_pages(out.getvalue(), "application/pdf")[0]


def _sent(request) -> dict:
    return json.loads(request.content)


def test_a_page_goes_to_coarena_as_an_image_with_the_page_schema(coarena):
    result = asyncio.run(workspace_ai.transcribe_band(_jpeg(), 1, 1))
    assert result["blocks"][0]["text"] == "សេចក្តីចម្លងសំបុត្របញ្ជាក់កំណើត" and result["paper_size"] == "A4"

    request = coarena.requests[0]
    assert str(request.url) == "https://coarena.test/api/v1/chat/completions"
    assert request.headers["Authorization"] == "Bearer test-coarena-key"
    body = _sent(request)
    assert body["model"] == "gemini-3-8-flash" and body["temperature"] == 0
    assert body["response_format"]["json_schema"]["schema"] == workspace_ai.PAGE_JSON_SCHEMA
    text, image = body["messages"][0]["content"]
    assert text["text"] == workspace_ai.transcription_prompt(1, 1)
    assert image["image_url"]["url"].startswith("data:image/jpeg;base64,")


def test_a_pdf_page_is_drawn_upright_as_an_image_first(coarena):
    asyncio.run(workspace_ai.transcribe_band(_pdf_page(rotate=90), 1, 1))
    url = _sent(coarena.requests[0])["messages"][0]["content"][1]["image_url"]["url"]
    assert url.startswith("data:image/jpeg;base64,")  # Coarena rejects PDFs
    img = Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1])))
    # Turned 90° as displayed: landscape, the bar now down the right-hand side, long side 2400 px.
    assert img.size == (2400, 1800)
    assert img.getpixel((5, 5))[0] > 200 and img.getpixel((img.size[0] - 5, 5))[0] < 50


def test_coarena_models_and_retry_plan(coarena, monkeypatch):
    assert workspace_ai.attempt_plan() == [("gemini-3-8-flash", 180.0), ("gemini-3-8-flash", 180.0)]
    monkeypatch.setattr(settings, "coarena_transcription_model", "gemini-4-argon")
    assert [m for m, _ in workspace_ai.attempt_plan()] == ["gemini-4-argon", "gemini-3-8-flash"]
    asyncio.run(workspace_ai.transcribe_band(_jpeg(), 1, 1))
    assert _sent(coarena.requests[-1])["model"] == "gemini-4-argon"


@pytest.mark.parametrize("choice, error, message", [
    ({"finish_reason": "length", "message": {"content": "{\"blocks\": ["}}, workspace_ai._TooMuchText,
     "page 1 has more text than the AI can return at once."),
    ({"finish_reason": "content_filter", "message": {"content": ""}}, workspace_ai.AIError,
     "the AI service declined to read page 1."),
    ({"finish_reason": "stop", "message": {"content": ""}}, workspace_ai.AIError, "the AI returned no result for page 1."),
    ({"finish_reason": "stop", "message": {"content": "not json"}}, workspace_ai.AIError,
     "the AI returned an unreadable result for page 1."),
])
def test_bad_replies_become_short_messages(coarena, choice, error, message):
    coarena.reply = staticmethod(lambda request: httpx.Response(200, json={"choices": [choice]}))
    with pytest.raises(error) as e:
        asyncio.run(workspace_ai.transcribe_band(_jpeg(), 1, 1))
    assert e.value.message == message


def test_json_in_a_code_fence_is_still_read(coarena):
    fenced = "```json\n" + json.dumps(PAGE) + "\n```"
    coarena.reply = staticmethod(lambda request: httpx.Response(200, json={"choices": [
        {"finish_reason": "stop", "message": {"content": fenced}}]}))
    assert asyncio.run(workspace_ai.transcribe_band(_jpeg(), 1, 1))["blocks"][0]["type"] == "title"


@pytest.mark.parametrize("status, message, retryable", [
    (401, "the Coarena API key was rejected.", False),
    (402, "the Coarena account has run out of credit.", False),
    (404, "the configured AI model is not available.", False),
    (429, "the AI service is busy, try again.", True),
    (503, "the AI service is busy, try again.", True),
    (400, "the AI service could not process the request.", True),
])
def test_coarena_http_errors_become_short_messages(coarena, status, message, retryable):
    coarena.reply = staticmethod(lambda request: httpx.Response(status, json={"error": {"message": "nope"}}))
    with pytest.raises(httpx.HTTPStatusError) as e:
        asyncio.run(workspace_ai.transcribe_band(_jpeg(), 1, 1))
    err = workspace_ai.describe_error(e.value)
    assert (err.message, err.retryable) == (message, retryable)


def test_a_dense_page_is_read_in_halves_through_coarena(coarena):
    def reply(request):
        prompt = _sent(request)["messages"][0]["content"][0]["text"]
        if "ONLY PART OF THIS PAGE" not in prompt:  # the whole page is too much for one reply
            return httpx.Response(200, json={"choices": [{"finish_reason": "length", "message": {"content": "{"}}]})
        top = "is at least 0 " in prompt
        block = dict(PAGE["blocks"][0], text="top half" if top else "bottom half")
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(
            {"paper_size": "A4", "orientation": "portrait", "blocks": [block]})}}]})

    coarena.reply = staticmethod(reply)
    result = asyncio.run(workspace_ai._transcribe_with_retry(_jpeg(), 1, 1))
    assert [b["text"] for b in result["blocks"]] == ["top half", "bottom half"]
