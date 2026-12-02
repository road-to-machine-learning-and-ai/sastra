"""Gemini for the Files workspace: page transcription and the editor's AI helpers.

Transcription runs page by page (a PDF is split into single-page PDFs) so long
documents never hit the output-token limit and each page's boxes are relative
to that page. Each page asks for structured JSON (PAGE_SCHEMA): the paper the
original was most likely printed on, and blocks with a type, the exact text
(or a table's cells), alignment, printed font size, boldness and Gemini's
native box_2d ([ymin, xmin, ymax, xmax] on 0..1000). services.workspace_content
turns that into the new paper and the editor's blocks.
"""
import asyncio
import base64
import functools
import json
import logging
import re
import weakref
from typing import Any, Dict, List, Optional, Tuple

import httpx
from fastapi.concurrency import run_in_threadpool
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from config import settings
from services import workspace_files
from services.gemini_config import build_generate_config
from services.workspace_content import (
    ALIGNS,
    BLOCK_TYPES,
    ORIENTATIONS,
    PAPER_SIZES_MM,
    choose_paper,
    convert_page_blocks,
    count_words,
)
from services.workspace_files import MAX_INLINE_BYTES, PagePart, UploadRejected, render_pdf_page
from services.workspace_store import PROCESSING, workspace_repo

logger = logging.getLogger("cambo.services.workspace_ai")

PAGE_TIMEOUT_SECONDS = 180.0
# With a separate TRANSCRIPTION_MODEL, a page slower than this moves to GEMINI_MODEL.
PRIMARY_TIMEOUT_SECONDS = 120.0
HELPER_TIMEOUT_SECONDS = 60.0
RETRY_DELAY_SECONDS = 3.0
TRANSCRIPTION_CONCURRENCY = 3
# Pages transcribed at once across ALL files and users, so many uploads at the same time
# queue up instead of all hitting Gemini together (and failing on rate limits).
GLOBAL_TRANSCRIPTION_CONCURRENCY = 6
TRANSCRIPTION_MAX_OUTPUT_TOKENS = 32768
# A page too dense for one reply is transcribed in horizontal bands: halves, then quarters.
MAX_BAND_SPLITS = 2
# A re-run is allowed while "processing" only if the job made no progress for this long.
STALE_PROCESSING_SECONDS = 15 * 60

NO_KEY = "No GEMINI_API_KEY is configured."
NO_COARENA_KEY = "No COARENA_API_KEY is configured."
FAILED = "Transcription failed: "


class AIError(Exception):
    """An AI failure with a short message that can be shown to the user."""

    def __init__(self, message: str, *, retryable: bool = True, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.retryable = retryable
        self.status_code = status_code


class _Abandoned(Exception):
    """The file was deleted (or re-queued) while it was being transcribed."""


class _TooMuchText(AIError):
    """The page's transcription doesn't fit in one reply; it can be read in bands."""


def _client(api_key: Optional[str] = None) -> genai.Client:
    keys = settings.gemini_key_list
    if not keys:
        raise AIError(NO_KEY, retryable=False, status_code=503)
    return genai.Client(api_key=api_key or keys[0])


def _key_problem(exc: BaseException) -> bool:
    """An error that belongs to the API key (quota used up, key rejected): another key may work."""
    if not isinstance(exc, genai_errors.APIError):
        return False
    code = getattr(exc, "code", None) or 0
    status = str(getattr(exc, "status", "") or "").upper()
    text = str(exc)
    return (
        code in (401, 403, 429)
        or status == "RESOURCE_EXHAUSTED"
        or "API_KEY_INVALID" in text
        or "API key not valid" in text
    )


# A Gemini model tuned on Google Cloud (Vertex AI) is named by its endpoint, e.g.
# projects/123/locations/us-central1/endpoints/456 (set as TRANSCRIPTION_MODEL).
_TUNED_ENDPOINT = re.compile(r"^projects/([^/]+)/locations/([^/]+)/endpoints/[^/]+$")


def is_tuned_model(model: Optional[str]) -> bool:
    return bool(_TUNED_ENDPOINT.match(model or ""))


@functools.lru_cache(maxsize=8)
def _cloud_client(project: str, location: str) -> genai.Client:
    """A Google Cloud client: signs in with the server's Google Cloud credentials
    (GOOGLE_APPLICATION_CREDENTIALS, a service-account key file), not GEMINI_API_KEY."""
    return genai.Client(vertexai=True, project=project, location=location)


async def _generate_content(**request: Any) -> Any:
    """generate_content with the configured keys in turn (GEMINI_API_KEY, then GEMINI_API_KEYS),
    moving to the next key when one is out of quota or rejected, like the chat provider does.
    A tuned model's endpoint is called through Google Cloud instead."""
    tuned = _TUNED_ENDPOINT.match(str(request.get("model") or ""))
    if tuned:
        return await _cloud_client(tuned.group(1), tuned.group(2)).aio.models.generate_content(**request)
    keys = settings.gemini_key_list
    if not keys:
        raise AIError(NO_KEY, retryable=False, status_code=503)
    for i, key in enumerate(keys):
        client = _client() if i == 0 else _client(key)
        try:
            return await client.aio.models.generate_content(**request)
        except Exception as e:
            if i == len(keys) - 1 or not _key_problem(e):
                raise
            logger.info("Gemini key %d of %d failed (%s); trying the next key", i + 1, len(keys), type(e).__name__)
    raise AssertionError("unreachable")


_global_limits: "weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore]" = weakref.WeakKeyDictionary()


def _global_limit() -> asyncio.Semaphore:
    """The process-wide page limit (one semaphore per event loop: tests run several loops)."""
    loop = asyncio.get_running_loop()
    sem = _global_limits.get(loop)
    if sem is None:
        sem = _global_limits[loop] = asyncio.Semaphore(GLOBAL_TRANSCRIPTION_CONCURRENCY)
    return sem


def _daily_quota_used_up(exc: "genai_errors.APIError") -> Optional[str]:
    """For a 429 that means a daily quota is used up (e.g. Gemini's free tier: a set number of
    requests per model per day), a message saying when to come back; None for other 429s.
    Retrying in a few seconds can't help, so "busy, try again" would mislead."""
    body = getattr(exc, "details", None)
    error = body.get("error", {}) if isinstance(body, dict) else {}
    details = error.get("details", []) if isinstance(error, dict) else []
    details = [d for d in details if isinstance(d, dict)] if isinstance(details, list) else []
    quota_ids = [str(v.get("quotaId", "")) for d in details for v in d.get("violations", []) if isinstance(v, dict)]
    if not any("PerDay" in q for q in quota_ids) and "per day" not in str(exc).lower():
        return None
    delay = next((str(d["retryDelay"]) for d in details if d.get("retryDelay")), "")
    seconds = float(delay[:-1]) if re.fullmatch(r"\d+(\.\d+)?s", delay) else 0.0
    if seconds >= 5400:
        when = f"in about {round(seconds / 3600)} hours"
    elif seconds >= 60:
        when = f"in about {max(1, round(seconds / 60))} minutes"
    else:
        when = "later"
    return f"the daily AI quota is used up. Try again {when}."


def describe_error(exc: BaseException) -> AIError:
    """Map SDK / network errors to a short reason (without the "Transcription failed" prefix)."""
    if isinstance(exc, AIError):
        return exc
    if isinstance(exc, (asyncio.TimeoutError, TimeoutError)):
        return AIError("the AI service took too long, try again.", status_code=504)
    if isinstance(exc, genai_errors.APIError):
        code = getattr(exc, "code", None) or 0
        status = str(getattr(exc, "status", "") or "").upper()
        if code == 429 or status == "RESOURCE_EXHAUSTED":
            used_up = _daily_quota_used_up(exc)
            if used_up:
                # Not retryable: the same model stays out of quota. A different model (with its own
                # quota) is still tried, see _transcribe_with_retry.
                return AIError(used_up, retryable=False, status_code=503)
        if code in (429, 500, 502, 503, 504) or status in ("RESOURCE_EXHAUSTED", "UNAVAILABLE", "INTERNAL"):
            return AIError("the AI service is busy, try again.", status_code=503)
        # A bad key comes back as 400 INVALID_ARGUMENT with reason API_KEY_INVALID.
        if code in (401, 403) or "API_KEY_INVALID" in str(exc) or "API key not valid" in str(exc):
            return AIError("the Gemini API key was rejected.", retryable=False, status_code=502)
        if code == 404:
            return AIError("the configured AI model is not available.", retryable=False, status_code=502)
        return AIError("the AI service could not process the request.", status_code=502)
    if isinstance(exc, httpx.HTTPStatusError):  # Coarena
        code = exc.response.status_code
        if code in (401, 403):
            return AIError("the Coarena API key was rejected.", retryable=False, status_code=502)
        if code == 402:
            return AIError("the Coarena account has run out of credit.", retryable=False, status_code=502)
        if code == 404:
            return AIError("the configured AI model is not available.", retryable=False, status_code=502)
        if code in (408, 429) or code >= 500:
            return AIError("the AI service is busy, try again.", status_code=503)
        return AIError("the AI service could not process the request.", status_code=502)
    if isinstance(exc, httpx.TransportError):
        return AIError("could not reach the AI service, try again.", status_code=503)
    if isinstance(exc, ConnectionError):
        return AIError("could not reach the AI service, try again.", status_code=503)
    return AIError("an unexpected error occurred, try again.", status_code=502)


# ---------------------------------------------------------------- transcription

_STRING = types.Schema(type=types.Type.STRING)

TABLE_CELL_SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "text": _STRING,
        "colspan": types.Schema(type=types.Type.INTEGER),
        "rowspan": types.Schema(type=types.Type.INTEGER),
        "header": types.Schema(type=types.Type.BOOLEAN),
    },
    required=["text"],
    property_ordering=["text", "colspan", "rowspan", "header"],
)

BLOCK_SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "type": types.Schema(type=types.Type.STRING, enum=list(BLOCK_TYPES)),
        "text": _STRING,
        "rows": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(type=types.Type.ARRAY, items=TABLE_CELL_SCHEMA),
        ),
        "uncertain": types.Schema(type=types.Type.ARRAY, items=_STRING),
        "align": types.Schema(type=types.Type.STRING, enum=list(ALIGNS)),
        "font_size": types.Schema(type=types.Type.NUMBER),
        "bold": types.Schema(type=types.Type.BOOLEAN),
        "box_2d": types.Schema(type=types.Type.ARRAY, items=types.Schema(type=types.Type.INTEGER)),
    },
    # "rows" is required (and [] for non-tables): when it was optional, lighter models
    # returned table blocks without their rows. "uncertain" is required for the same reason.
    required=["type", "text", "rows", "uncertain", "align", "font_size", "bold", "box_2d"],
    property_ordering=["type", "text", "rows", "uncertain", "align", "font_size", "bold", "box_2d"],
)

PAGE_SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "paper_size": types.Schema(type=types.Type.STRING, enum=list(PAPER_SIZES_MM)),
        "orientation": types.Schema(type=types.Type.STRING, enum=list(ORIENTATIONS)),
        "blocks": types.Schema(type=types.Type.ARRAY, items=BLOCK_SCHEMA),
    },
    required=["paper_size", "orientation", "blocks"],
    property_ordering=["paper_size", "orientation", "blocks"],
)


def _band_rule(band: Optional[Tuple[int, int]]) -> str:
    if band is None:
        return ""
    top, bottom = band
    return f"""
- ONLY PART OF THIS PAGE: transcribe only the blocks whose top edge (box_2d ymin) is at least {top} and below {bottom}, on the 0-1000 scale of the whole page. Leave out every block that starts above {top} or at/below {bottom}, even if it runs into this part. box_2d stays relative to the WHOLE page, and paper_size / orientation describe the whole page."""


def transcription_prompt(page_no: int, page_total: int, band: Optional[Tuple[int, int]] = None) -> str:
    where = f"page {page_no} of {page_total} of a document" if page_total > 1 else "a document page"
    return f"""You are transcribing {where} so that it can be rebuilt on a new, clean sheet of paper in a text editor. The page may be printed, handwritten, or both (for example a printed form filled in by hand). Transcribe ALL of the text on this page, exactly as written, as a list of layout blocks in natural reading order (top to bottom; in multi-column layouts finish one column before starting the next).

Rules:
- Faithful transcription only. Copy every word and character exactly as written or printed. Do NOT translate, summarise, paraphrase, correct, complete, reorder or add anything, and never describe the page instead of transcribing it.{_band_rule(band)}
- Khmer: preserve the exact Khmer spelling, including subscript consonants (ជើង), vowels, diacritics and the order of characters. Never romanise or "fix" Khmer words. Keep Khmer numerals (០-៩) as Khmer numerals and Latin text as Latin text.
- Khmer accuracy is critical. Transcribe each character precisely and in the correct left-to-right, top-to-bottom order:
  - A subscript consonant (coeng, the small ្ shape under a consonant) MUST follow its base consonant and keep its own vowel if any (e.g. ធ្ង, ស្ដ, ម៉្ក). Do not drop the coeng or swap base/subscript order.
  - Keep dependent vowels and diacritics attached to their consonant in the visual order shown; do not move a vowel to the previous or next consonant. Distinguish easily-confused pairs by their shape: រ vs ឫ vs ឬ, ន vs ណ, ជ vs ឈ, ស vs ឝ, ក vs ខ, ប vs ផ, ត vs ថ, ច vs ឆ.
  - Preserve zero-width spaces and the absence of spaces: Khmer words are not separated by spaces, so do not insert spaces inside a word or phrase. Only put a space where the original visibly has one (e.g. between a Khmer phrase and a Latin/number token).
  - Keep a leading/trailing ratee character (៕), the repetition mark (ៗ), and the ornate marks (៛ ៊ ់ ៍ ៎ ័ ៑ ្ ៓ ។ ៕ ៖ ៗ ៘ ៙ ៚ ៛ ៜ ៝ ៞ ៟ ០ ១ ២ ៣ ៤ ៥ ៦ ៧ ៨ ៩ ៪ ៫ ៬ ៭ ៮ ៯ ៰ ៱ ៲ ៳ ៴ ៵) exactly as printed.
  - If a Khmer character is genuinely illegible, give your best reading rather than a Latin or Thai look-alike (and list it in "uncertain"); never transliterate Khmer into Latin letters and never use Thai letters for Khmer.
- Handwriting (letters, notes, notebooks, exam papers, forms filled in by hand):
  - Read each word in the context of its whole line. Handwritten Khmer often joins strokes, simplifies subscripts and places vowels loosely: choose the reading that forms the real Khmer word the writer most likely wrote, but never replace what is written with a different word, and keep the writer's own spelling even when it is non-standard.
  - Leave out text that is crossed out. A word written above the line or in the margin with a caret or arrow goes where the mark points. A margin note that isn't tied to a place is its own "caption" block.
  - Ignore ruled lines, grid lines, holes, folds and stains. A signature is skipped unless it contains a readable name, which is then transcribed as written.
  - On a form, keep each printed label together with the handwritten value next to it, on the same line, exactly as written.
- uncertain: list every word or short phrase in this block that you are NOT sure you read correctly (faint, smudged, cut off, overwritten, or unclear handwriting), each copied exactly as it appears in your "text" (for a table, as it appears in its cell). These are highlighted for the user to check against the original, so list a doubtful reading rather than guessing silently. Use [] when you are confident about the whole block.
- One block per visual unit: the document title, a heading, a paragraph, a caption, a single list item, a single line of a form, or a whole table. Do not merge separate paragraphs. Inside a paragraph, join lines that only wrap because of the page or column width into one continuous line (Khmer: join with no space, since Khmer does not separate words with spaces; Latin text: join with a single space; re-join words hyphenated across a line). Use "\\n" only where the text really starts a new line, such as verse, addresses, or a deliberate line break.
- Tables: a real grid table (a table with ruled lines, or text clearly laid out in rows and columns) is ONE block of type "table". Its "text" is "" and "rows" holds every row of the table, top to bottom, each row a list of its cells from left to right in normal HTML-table order: a cell merged across several columns or rows appears once, in its first row, with "colspan" / "rowspan" set to how many columns / rows it covers, and the positions it covers are left out of the rows below or to the right. "header" is true for header cells such as column titles. Give an empty cell as {{"text": ""}} so the columns line up. Never put a table into "text" or join cells with " | ". Every block that is not a table has "rows": [].
- Forms: a form written as lines of text with dotted leaders or blanks (for example "១.នាមត្រកូល..........អឿន វ៉ាធ់..........") is NOT a table. Each line stays one "body" block with the label, the dots and the filled-in value exactly as written, dots included.
- type: "title" for the main document title; "heading" for section headings and prominent header lines (for example the national motto or the name of a ministry at the top of an official letter); "body" for paragraphs, form lines, letterhead lines, reference numbers, dates, addresses, signatures and other running text; "caption" only for the caption of a picture, a footnote, or a page number; "list_item" for each item of a numbered or bulleted list (keep numbers such as "1." or "ក." but leave out bullet symbols such as •); "table" for a table as described above.
- align: how the block sits on the page: "left", "center", "right", or "justify" (a paragraph whose lines run evenly to both edges). For a table: how the text sits inside its cells (most printed tables centre it).
- font_size: the size of the block's text in points as printed on the paper_size you chose (normal body text is usually 10 to 13 pt; headings and titles are larger). For handwriting, the size a printed font would need to fill the same space. For a table, the size of its cell text.
- bold: true if the block's text is bold.
- box_2d: the block's bounding box on this page as [ymin, xmin, ymax, xmax], integers from 0 to 1000 relative to the page's height and width. For a table, the box of the whole table.
- paper_size and orientation: the standard paper this page was most likely written or printed on ("A4" for most documents; "Letter" or "Legal" for American-style documents; "A5", "B5" or "A3" only when the page is clearly that size) and whether it is "portrait" or "landscape".
- If a character is illegible, give your best reading; never invent text that is not there. Ignore pictures and decoration that contain no text.
- If the page has no text, return an empty "blocks" list."""


def parse_transcription(resp: Any, page_no: int) -> Dict[str, Any]:
    """The model's reply -> {"blocks": [raw block], "paper_size", "orientation"}.

    paper_size / orientation are None when missing or not one of the allowed
    values; the blocks themselves are checked later by convert_page_blocks.
    """
    feedback = getattr(resp, "prompt_feedback", None)
    if feedback is not None and getattr(feedback, "block_reason", None):
        raise AIError(f"the AI service declined to read page {page_no}.", retryable=False)
    candidates = getattr(resp, "candidates", None) or []
    finish = getattr(candidates[0], "finish_reason", None) if candidates else None
    if finish == types.FinishReason.MAX_TOKENS:
        raise _TooMuchText(f"page {page_no} has more text than the AI can return at once.", retryable=False)
    if finish in (types.FinishReason.SAFETY, types.FinishReason.PROHIBITED_CONTENT, types.FinishReason.BLOCKLIST):
        raise AIError(f"the AI service declined to read page {page_no}.", retryable=False)
    text = getattr(resp, "text", None)
    if not text:
        raise AIError(f"the AI returned no result for page {page_no}.")
    try:
        data = json.loads(text)
    except ValueError:
        raise AIError(f"the AI returned an unreadable result for page {page_no}.")
    return page_result(data, page_no)


def page_result(data: Any, page_no: int) -> Dict[str, Any]:
    """A page's parsed JSON (or a bare list of blocks) -> the normalised page result."""
    blocks = data.get("blocks") if isinstance(data, dict) else data
    if not isinstance(blocks, list):
        raise AIError(f"the AI returned an unreadable result for page {page_no}.")
    meta = data if isinstance(data, dict) else {}
    return {
        "blocks": blocks,
        "paper_size": meta.get("paper_size") if meta.get("paper_size") in PAPER_SIZES_MM else None,
        "orientation": meta.get("orientation") if meta.get("orientation") in ORIENTATIONS else None,
    }


# The same page schema as JSON Schema, for OpenAI-compatible APIs (Coarena).
PAGE_JSON_SCHEMA: Dict[str, Any] = PAGE_SCHEMA.json_schema.model_dump(exclude_none=True, mode="json")


def _coarena_http() -> httpx.AsyncClient:
    """The HTTP client for Coarena calls (tests swap in a mock transport here)."""
    return httpx.AsyncClient(timeout=PAGE_TIMEOUT_SECONDS)


def parse_coarena_transcription(body: Any, page_no: int) -> Dict[str, Any]:
    """A Coarena /chat/completions reply -> {"blocks", "paper_size", "orientation"} (like parse_transcription)."""
    choices = body.get("choices") if isinstance(body, dict) else None
    choice = choices[0] if isinstance(choices, list) and choices and isinstance(choices[0], dict) else {}
    finish = choice.get("finish_reason")
    if finish == "length":
        raise _TooMuchText(f"page {page_no} has more text than the AI can return at once.", retryable=False)
    message = choice.get("message") if isinstance(choice.get("message"), dict) else {}
    if finish == "content_filter" or message.get("refusal"):
        raise AIError(f"the AI service declined to read page {page_no}.", retryable=False)
    text = (message.get("content") or "").strip()
    # Some models wrap the JSON in a ```json fence even when asked for JSON only.
    fenced = re.fullmatch(r"```(?:json)?\s*(.*?)\s*```", text, re.S)
    text = fenced.group(1) if fenced else text
    if not text:
        raise AIError(f"the AI returned no result for page {page_no}.")
    try:
        data = json.loads(text)
    except ValueError:
        raise AIError(f"the AI returned an unreadable result for page {page_no}.")
    return page_result(data, page_no)


async def _coarena_transcribe_band(
    part: PagePart, page_no: int, page_total: int, model: str, band: Optional[Tuple[int, int]]
) -> Dict[str, Any]:
    """Like transcribe_band, through Coarena's OpenAI-compatible API. Coarena reads images only,
    so a PDF page is drawn as an image first."""
    if part.mime_type == "application/pdf":
        part = await run_in_threadpool(render_pdf_page, part.data)
    image = "data:%s;base64,%s" % (part.mime_type, base64.b64encode(part.data).decode("ascii"))
    payload = {
        "model": model,
        "temperature": 0,
        "max_tokens": TRANSCRIPTION_MAX_OUTPUT_TOKENS,
        "response_format": {"type": "json_schema", "json_schema": {"name": "page", "schema": PAGE_JSON_SCHEMA}},
        "messages": [{"role": "user", "content": [
            {"type": "text", "text": transcription_prompt(page_no, page_total, band)},
            {"type": "image_url", "image_url": {"url": image}},
        ]}],
    }
    async with _coarena_http() as client:
        response = await client.post(
            f"{settings.coarena_base_url.rstrip('/')}/chat/completions",
            headers={"Authorization": f"Bearer {settings.coarena_api_key}"},
            json=payload,
        )
        response.raise_for_status()
        try:
            body = response.json()
        except ValueError:
            raise AIError(f"the AI returned an unreadable result for page {page_no}.")
    return parse_coarena_transcription(body, page_no)


async def transcribe_band(
    part: PagePart, page_no: int, page_total: int, model: Optional[str] = None, band: Optional[Tuple[int, int]] = None
) -> Dict[str, Any]:
    """The page (or one horizontal band of it) -> {"blocks", "paper_size", "orientation"}."""
    if settings.transcribes_with_coarena:
        return await _coarena_transcribe_band(
            part, page_no, page_total, model or settings.coarena_transcription_model_name, band
        )
    target_model = model or settings.transcription_model_name
    resp = await _generate_content(
        model=target_model,
        contents=[
            types.Part.from_bytes(data=part.data, mime_type=part.mime_type),
            transcription_prompt(page_no, page_total, band),
        ],
        config=build_generate_config(
            target_model,
            response_mime_type="application/json",
            response_schema=PAGE_SCHEMA,
            temperature=0,
            max_output_tokens=TRANSCRIPTION_MAX_OUTPUT_TOKENS,
            thinking_level="low",
        ),
    )
    return parse_transcription(resp, page_no)


async def transcribe_page(part: PagePart, page_no: int, page_total: int, model: Optional[str] = None) -> Dict[str, Any]:
    """One page -> {"blocks": raw model blocks, "paper_size", "orientation"} (see parse_transcription)."""
    return await transcribe_band(part, page_no, page_total, model=model)


async def transcribe_in_bands(
    part: PagePart, page_no: int, page_total: int, model: Optional[str], band: Tuple[int, int] = (0, 1000), depth: int = 0
) -> Dict[str, Any]:
    """A page too dense for one reply, read as top and bottom halves (each split again if needed)."""
    top, bottom = band
    middle = (top + bottom) // 2
    blocks: List[Any] = []
    meta: Dict[str, Any] = {}
    for sub in ((top, middle), (middle, bottom)):
        try:
            result = page_result(await transcribe_band(part, page_no, page_total, model=model, band=sub), page_no)
        except _TooMuchText:
            if depth + 1 >= MAX_BAND_SPLITS:
                raise
            result = await transcribe_in_bands(part, page_no, page_total, model, sub, depth + 1)
        new = result["blocks"]
        # A block on the boundary can be read by both bands: keep one copy.
        if blocks and new and isinstance(blocks[-1], dict) and isinstance(new[0], dict) and blocks[-1].get("text") and blocks[-1].get("text") == new[0].get("text"):
            new = new[1:]
        blocks.extend(new)
        meta = meta or result
    return {"blocks": blocks, "paper_size": meta.get("paper_size"), "orientation": meta.get("orientation")}


def attempt_plan() -> List[tuple]:
    """The models to try for one page, in order, each with its time limit.

    When TRANSCRIPTION_MODEL is a stronger (and often busier) model than
    GEMINI_MODEL, a page that fails or is too slow on it is retried once on
    GEMINI_MODEL, so a busy or misconfigured model never makes an upload fail.
    With a single model, the page is simply retried once. Through Coarena, the same goes for
    COARENA_TRANSCRIPTION_MODEL and COARENA_MODEL.
    """
    if settings.transcribes_with_coarena:
        primary, fallback = settings.coarena_transcription_model_name, settings.coarena_model
    else:
        primary, fallback = settings.transcription_model_name, settings.gemini_model
    if fallback and fallback != primary:
        return [(primary, PRIMARY_TIMEOUT_SECONDS), (fallback, PAGE_TIMEOUT_SECONDS)]
    return [(primary, PAGE_TIMEOUT_SECONDS), (primary, PAGE_TIMEOUT_SECONDS)]


async def _transcribe_with_retry(part: PagePart, page_no: int, page_total: int) -> Dict[str, Any]:
    plan = attempt_plan()
    for i, (model, timeout) in enumerate(plan):
        last = i == len(plan) - 1
        switching = not last and plan[i + 1][0] != model
        try:
            async with _global_limit():
                try:
                    result = await asyncio.wait_for(transcribe_page(part, page_no, page_total, model=model), timeout)
                except _TooMuchText:
                    logger.info("Page %d is too dense for one reply; reading it in parts", page_no)
                    result = await asyncio.wait_for(transcribe_in_bands(part, page_no, page_total, model), timeout * 3)
            logger.info("Page %d transcribed with %s", page_no, model)
            return page_result(result, page_no)
        except Exception as e:
            err = describe_error(e)
            # A different model is worth trying even after a "permanent" error
            # (e.g. the configured model name doesn't exist).
            if last or (not err.retryable and not switching):
                if not isinstance(e, AIError):
                    logger.warning("Transcription of page %d failed: %r", page_no, e)
                raise err
            logger.info("Page %d failed on %s (%s); trying %s", page_no, model, err.message, plan[i + 1][0])
            if not switching:
                await asyncio.sleep(RETRY_DELAY_SECONDS)
    raise AssertionError("unreachable")


async def _transcribe_file(file_id: str) -> None:
    rec = await workspace_repo.get_file_for_job(file_id)
    if not rec or rec["status"] != PROCESSING:
        return
    if not rec["storage_path"]:
        raise AIError("this document was written in the editor; there is no scan to read.", retryable=False)
    if settings.transcribes_with_coarena:
        if not settings.coarena_api_key:
            raise AIError(NO_COARENA_KEY, retryable=False)
    elif not settings.gemini_key_list and not is_tuned_model(settings.transcription_model_name):
        raise AIError(NO_KEY, retryable=False)
    try:
        data = await run_in_threadpool(workspace_files.read_original, rec["storage_path"])
    except FileNotFoundError:
        raise AIError("the uploaded file is missing; upload it again.", retryable=False)
    try:
        parts = await run_in_threadpool(workspace_files.split_pages, data, rec["mime_type"])
    except UploadRejected as e:
        raise AIError(e.detail, retryable=False)
    except Exception:
        logger.exception("Could not split %s into pages", file_id)
        raise AIError("the file could not be read.", retryable=False)
    for i, part in enumerate(parts):
        if len(part.data) > MAX_INLINE_BYTES:
            raise AIError(f"page {i + 1} is too large to send to the AI service.", retryable=False)

    total = len(parts)
    if not await workspace_repo.set_progress(file_id, 0, total):
        raise _Abandoned()
    results: List[Optional[Dict[str, Any]]] = [None] * total
    done = 0
    lock = asyncio.Lock()
    sem = asyncio.Semaphore(TRANSCRIPTION_CONCURRENCY)

    async def work(i: int) -> None:
        nonlocal done
        async with sem:
            results[i] = await _transcribe_with_retry(parts[i], i + 1, total)
        async with lock:
            done += 1
            if not await workspace_repo.set_progress(file_id, done, total):
                raise _Abandoned()

    tasks = [asyncio.create_task(work(i)) for i in range(total)]
    try:
        await asyncio.gather(*tasks)
    except BaseException:
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        raise

    content = build_content(parts, results, rec["mime_type"] == "application/pdf")
    await workspace_repo.finish_transcription(file_id, content, count_words(content))


def build_content(parts: List[PagePart], results: List[Optional[Dict[str, Any]]], is_pdf: bool) -> Dict[str, Any]:
    """Per-page model results -> WorkspaceContent: the new paper first (spacing
    and indents are measured on it), then each page's blocks."""
    pages = [
        {**(results[i] or {"blocks": []}), "width": parts[i].width, "height": parts[i].height}
        for i in range(len(parts))
    ]
    paper = choose_paper(pages, is_pdf=is_pdf)
    seen_ids: set = set()
    return {
        "pages": [
            {
                "index": i,
                "width": p["width"],
                "height": p["height"],
                "blocks": convert_page_blocks(p.get("blocks") or [], seen_ids, paper),
            }
            for i, p in enumerate(pages)
        ],
        "paper": paper,
    }


async def _fail(file_id: str, message: str) -> None:
    try:
        await workspace_repo.fail_transcription(file_id, message)
    except Exception:
        logger.exception("Could not mark workspace file %s as failed", file_id)


async def run_transcription(file_id: str) -> None:
    """Background job: transcribe every page, then status "ready" (version 1) or "failed".

    Never raises and never leaves the file in "processing".
    """
    try:
        await _transcribe_file(file_id)
    except _Abandoned:
        logger.info("Workspace file %s was deleted or re-queued during transcription", file_id)
    except AIError as e:
        msg = e.message if e.message in (NO_KEY, NO_COARENA_KEY) else FAILED + e.message
        await _fail(file_id, msg)
    except asyncio.CancelledError:
        await _fail(file_id, "Transcription was interrupted. Run it again.")
        raise
    except Exception:
        logger.exception("Transcription of workspace file %s crashed", file_id)
        await _fail(file_id, FAILED + "an unexpected error occurred, try again.")


# ---------------------------------------------------------------- editor helpers

DEFAULT_REWRITE_INSTRUCTION = "Fix spelling, grammar and punctuation. Keep the meaning and otherwise keep the wording."

LANGUAGES = {
    "km": "Khmer (ភាសាខ្មែរ), using standard Khmer spelling",
    "en": "English",
    "fr": "French",
    "zh": "Simplified Chinese",
}


def rewrite_prompt(instruction: Optional[str]) -> str:
    return (
        "You are a careful editor. Rewrite the user's text following this instruction:\n"
        f"{(instruction or '').strip() or DEFAULT_REWRITE_INSTRUCTION}\n\n"
        "Rules:\n"
        "- Answer in the same language as the text (Khmer stays Khmer, English stays English, mixed stays mixed). Never translate.\n"
        "- Keep the meaning, names, numbers and facts; add nothing new.\n"
        "- Keep the line breaks and paragraph structure.\n"
        "- Khmer: use standard Khmer spelling and keep Khmer numerals as written.\n"
        "- Output only the rewritten text: no explanations, notes, quotes or markdown."
    )


def translate_prompt(target: str) -> str:
    return (
        f"Translate the user's text into {LANGUAGES[target]}.\n"
        "Output only the translation: no explanations, notes, transliteration, quotes or markdown.\n"
        "Keep the line breaks, names and numbers of the original. Parts already in the target language stay as they are."
    )


def _clean_reply(text: str) -> str:
    text = (text or "").strip()
    if text.startswith("```") and text.endswith("```") and len(text) > 6:
        text = text[3:-3]
        first, nl, rest = text.partition("\n")
        if nl and first.strip().isalpha():  # drop a language tag line
            text = rest
        text = text.strip()
    return text


async def _generate_text(system: str, text: str, temperature: float) -> str:
    """Plain-text generation. Raises AIError (status_code for the HTTP response)."""
    _client()  # fails fast with NO_KEY when no key is configured
    try:
        resp = await asyncio.wait_for(
            _generate_content(
                model=settings.gemini_model,
                contents=text,
                config=build_generate_config(
                    settings.gemini_model,
                    system_instruction=system,
                    temperature=temperature,
                    max_output_tokens=settings.gemini_max_tokens,
                ),
            ),
            HELPER_TIMEOUT_SECONDS,
        )
    except Exception as e:
        err = describe_error(e)
        if not isinstance(e, AIError):
            logger.warning("Workspace AI helper failed: %r", e)
        raise AIError("The AI request failed: " + err.message, status_code=err.status_code)
    out = _clean_reply(getattr(resp, "text", None) or "")
    if not out:
        raise AIError("The AI returned an empty answer, try again.", status_code=502)
    return out


async def rewrite_text(text: str, instruction: Optional[str] = None) -> str:
    return await _generate_text(rewrite_prompt(instruction), text, temperature=0.3)


async def translate_text(text: str, target: str) -> str:
    return await _generate_text(translate_prompt(target), text, temperature=0.2)
