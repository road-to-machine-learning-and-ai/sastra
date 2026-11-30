"""OCR output quality: Khmer clean-up, words to check, dense pages, keys and the global limit."""
import asyncio

import pytest
from google.genai import errors as genai_errors

from config import settings
from services import workspace_ai
from services.khmer_text import normalize_khmer, thai_lao_words
from services.workspace_content import convert_page_blocks
from services.workspace_files import PagePart
from test_workspace import API, _folder, _ready_file, _user, client  # noqa: F401  (client is a fixture)

COENG, AA, AM = "្", "ា", "ំ"


def test_khmer_normalizer_fixes_only_broken_order():
    assert normalize_khmer("ក" + AA + COENG + "ត") == "ក្តា"  # vowel typed before the subscript
    assert normalize_khmer("ក" + AM + AA) == "កាំ"  # ំ before its vowel
    assert normalize_khmer("សេាម") == "សោម"  # two-part vowel -> its own character
    assert normalize_khmer("ឣក") == "អក"  # deprecated independent vowel
    assert normalize_khmer("ក\u200b" + AA) == "កា"  # zero-width space inside a syllable
    assert normalize_khmer("ពាក្យ\u200b\u200bថ្មី") == "ពាក្យ\u200bថ្មី"
    # Correct text, Latin text and mixed text are untouched.
    for text in ("ព្រះរាជាណាចក្រកម្ពុជា", "ស្ត្រី និង កុមារ", "ប៊ីស៊ីយូ", "Hello world", "លេខ ១២៣ / No. 123"):
        assert normalize_khmer(text) == text
    assert thai_lao_words("សួស្តី สวัสดี ពិភពលោក") == ["สวัสดี"]
    assert thai_lao_words("Hello สวัสดี") == []  # only flagged inside Khmer text


def test_blocks_keep_words_to_check():
    blocks = convert_page_blocks([
        {"type": "body", "text": "ខ្ញុំ" + AM + AA + "ទៅសាលារៀន", "uncertain": ["សាលារៀន", "not in text", 7, "សាលារៀន"], "box_2d": [100, 100, 200, 900]},
        {"type": "body", "text": "សួស្តី สวัสดี", "uncertain": [], "box_2d": [300, 100, 400, 900]},
        {"type": "body", "text": "Clear text", "uncertain": [], "box_2d": [500, 100, 600, 900]},
        {"type": "table", "text": "", "rows": [[{"text": "ឈ្មោះ"}, {"text": "សុខា"}]], "uncertain": ["សុខា"], "box_2d": [700, 100, 800, 900]},
    ], set())
    assert blocks[0]["uncertain"] == ["សាលារៀន"]
    assert "ំា" not in blocks[0]["html"]  # the Khmer was put in standard order
    assert blocks[1]["uncertain"] == ["สวัสดี"]  # Thai look-alikes are always flagged
    assert "uncertain" not in blocks[2]
    assert blocks[3]["uncertain"] == ["សុខា"]


def test_words_to_check_survive_saving_until_cleared(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    got = _ready_file(client, h, folder["id"])
    fid, content, version = got["file"]["id"], got["content"], got["file"]["version"]
    block = content["pages"][0]["blocks"][1]
    block["uncertain"] = ["second line"]
    r = client.put(f"{API}/files/{fid}/content", json={"content": content, "base_version": version}, headers=h)
    assert r.status_code == 200, r.text
    saved = client.get(f"{API}/files/{fid}", headers=h).json()["content"]
    assert saved["pages"][0]["blocks"][1]["uncertain"] == ["second line"]
    # "Mark as checked" removes them.
    block.pop("uncertain")
    client.put(f"{API}/files/{fid}/content", json={"content": content, "base_version": version + 1}, headers=h)
    saved = client.get(f"{API}/files/{fid}", headers=h).json()["content"]
    assert "uncertain" not in saved["pages"][0]["blocks"][1]


def test_prompt_and_schema_cover_handwriting():
    prompt = workspace_ai.transcription_prompt(1, 1)
    assert "Handwriting" in prompt and "crossed out" in prompt and "uncertain" in prompt
    assert "ONLY PART OF THIS PAGE" not in prompt
    band = workspace_ai.transcription_prompt(1, 1, (500, 1000))
    assert "at least 500 and below 1000" in band
    assert "uncertain" in workspace_ai.BLOCK_SCHEMA.required


def test_dense_page_is_read_in_bands(monkeypatch):
    calls = []

    async def full_page(*_a, **_k):
        raise workspace_ai._TooMuchText("page 1 has more text than the AI can return at once.", retryable=False)

    async def band(part, page_no, page_total, model=None, band=None):
        calls.append(band)
        if band == (0, 500):
            return {"blocks": [{"type": "body", "text": "top"}, {"type": "body", "text": "middle"}], "paper_size": "A4", "orientation": "portrait"}
        return {"blocks": [{"type": "body", "text": "middle"}, {"type": "body", "text": "bottom"}], "paper_size": None, "orientation": None}

    monkeypatch.setattr(workspace_ai, "transcribe_page", full_page)
    monkeypatch.setattr(workspace_ai, "transcribe_band", band)
    part = PagePart(b"x", "image/png", 100, 100)
    result = asyncio.run(workspace_ai._transcribe_with_retry(part, 1, 1))
    assert calls == [(0, 500), (500, 1000)]
    assert [b["text"] for b in result["blocks"]] == ["top", "middle", "bottom"]  # boundary block once
    assert result["paper_size"] == "A4"


def test_out_of_quota_key_moves_to_the_next(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "key1")
    monkeypatch.setattr(settings, "gemini_api_keys", "key2")
    used = []

    class Models:
        def __init__(self, key):
            self.key = key

        async def generate_content(self, **_):
            used.append(self.key)
            if self.key == "key1":
                raise genai_errors.ClientError(429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED"}})
            return "reply"

    def fake_client(api_key=None):
        key = api_key or "key1"
        return type("C", (), {"aio": type("A", (), {"models": Models(key)})()})()

    monkeypatch.setattr(workspace_ai, "_client", fake_client)
    assert asyncio.run(workspace_ai._generate_content(model="m", contents="x")) == "reply"
    assert used == ["key1", "key2"]

    # Errors that aren't about the key are not retried with another key.
    used.clear()

    class Broken(Models):
        async def generate_content(self, **_):
            used.append(self.key)
            raise genai_errors.ClientError(400, {"error": {"code": 400, "status": "INVALID_ARGUMENT"}})

    monkeypatch.setattr(workspace_ai, "_client", lambda api_key=None: type("C", (), {"aio": type("A", (), {"models": Broken(api_key or "key1")})()})())
    with pytest.raises(genai_errors.ClientError):
        asyncio.run(workspace_ai._generate_content(model="m", contents="x"))
    assert used == ["key1"]


def test_pages_share_one_limit_across_files():
    async def check():
        a, b = workspace_ai._global_limit(), workspace_ai._global_limit()
        assert a is b
        assert a._value == workspace_ai.GLOBAL_TRANSCRIPTION_CONCURRENCY

    asyncio.run(check())


def test_chat_images_go_to_ocr_unless_the_question_is_about_the_picture():
    from services.chat_service import ChatService

    img = ["data:image/png;base64,abc"]
    is_ocr = ChatService.is_ocr_query
    for message in ("", "?", "What does this say?", "Read my handwriting please", "សូមអានលិខិតនេះ", "Can you summarise this letter for me", "ជួយផង"):
        assert is_ocr(message, image_data=img), message
    for message in ("What temple is this?", "Who is the man in this photo?", "Describe the scene in this picture", "តើនេះជាប្រាសាទអ្វី?"):
        assert not is_ocr(message, image_data=img), message
    assert not is_ocr("What temple is this?")  # no image, no OCR


def test_small_chat_photos_are_enlarged_for_ocr():
    import base64
    import io

    from PIL import Image

    from services.chat_service import ChatService

    buf = io.BytesIO()
    Image.new("RGB", (600, 400), "white").save(buf, format="PNG")
    url = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
    out = ChatService.prepare_ocr_images([url, "data:image/png;base64,not-an-image"])
    assert out[0].startswith("data:image/jpeg;base64,")
    with Image.open(io.BytesIO(base64.b64decode(out[0].partition(",")[2]))) as img:
        assert max(img.size) > 600  # upscaled so small glyphs are readable
    assert out[1] == "data:image/png;base64,not-an-image"  # unreadable input is passed through


def test_character_error_rate():
    from services.ocr_eval import character_error_rate, edit_distance

    assert edit_distance("kitten", "sitting") == 3
    assert character_error_rate("សួស្តី ពិភពលោក", "សួស្តីពិភពលោក") == 0.0  # spacing doesn't count
    assert character_error_rate("ក" + AM + AA, "កាំ") == 0.0  # nor does character order the clean-up fixes
    assert round(character_error_rate("abcx", "abcd"), 2) == 0.25
    assert character_error_rate("", "") == 0.0 and character_error_rate("x", "") == 1.0


def test_benchmark_scores_a_sample_folder(tmp_path, monkeypatch, capsys):
    import io

    from PIL import Image

    import ocr_benchmark

    Image.new("RGB", (800, 600), "white").save(tmp_path / "note.png")
    (tmp_path / "note.txt").write_text("សួស្តី ពិភពលោក", encoding="utf-8")
    (tmp_path / "unlabelled.png").write_bytes((tmp_path / "note.png").read_bytes())

    async def fake(part, page_no, page_total):
        return {"blocks": [{"type": "body", "text": "សួស្តីពិភពលោគ", "uncertain": ["លោគ"], "box_2d": [100, 100, 200, 900]}], "paper_size": "A4", "orientation": "portrait"}

    monkeypatch.setattr(ocr_benchmark.workspace_ai, "_transcribe_with_retry", fake)
    out = tmp_path / "r.json"
    assert asyncio.run(ocr_benchmark.run(tmp_path, out)) == 0
    report = io.StringIO(capsys.readouterr().out).getvalue()
    assert "note.png" in report and "unlabelled" not in report
    import json
    result = json.loads(out.read_text(encoding="utf-8"))
    assert result["samples"][0]["flagged"] == 1
    assert 0 < result["overall_cer"] < 0.2  # one wrong letter out of 13
