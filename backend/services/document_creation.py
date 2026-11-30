"""Draft a complete document before exporting it."""

import re
from starlette.concurrency import run_in_threadpool

from providers.factory import provider_factory
from prompts.builder import resolve_reply_language
from services.doc_generator import TWO_COLUMN_MARKER, doc_generator

# "left and right", "two columns", "sidebar", "ពីរជួរ", "ឆ្វេង … ស្ដាំ": a page in two columns.
TWO_COLUMN = re.compile(
    r"\b(?:two|2)[\s-]*col(?:umn)?s?\b|\bside[\s-]*bar\b|\bleft\b.{0,30}\bright\b|\bright\b.{0,30}\bleft\b|\bsplit\b.{0,20}\b(?:page|layout)\b"
    r"|ពីរជួរ|ពីរផ្នែក|ឆ្វេង.{0,30}ស្តាំ|ឆ្វេង.{0,30}ស្ដាំ",
    re.I,
)
# Documents with a set form (facts in sections, or a letter's parts), not an essay.
SHORT_FORM = re.compile(
    r"\b(?:cv|c\.v\.|resume|résumé|curriculum vitae|cover letter|letter|invoice|receipt|quotation|certificate|form|application"
    r"|menu|card|invitation|flyer|poster|agenda|memo)\b"
    r"|ប្រវត្តិរូប|លិខិត|វិក្កយបត្រ|បង្កាន់ដៃ|វិញ្ញាបនបត្រ|ពាក្យសុំ|សំបុត្រ|របៀបវារៈ|មុខម្ហូប",
    re.I,
)


def document_block(meta: dict) -> str:
    return (
        "[DOCUMENT_GENERATED]\n"
        f"Title: {meta['title']}\n"
        f"Format: {meta['format'].upper()}\n"
        f"Filename: {meta['filename']}\n"
        f"Size: {meta['size_formatted']}\n"
        f"Download URL: {meta['download_url']}\n"
        f"Document ID: {meta['id']}\n"
        "[/DOCUMENT_GENERATED]"
    )


def _instructions(short_form: bool, two_column: bool, has_context: bool) -> str:
    if short_form:
        rules = (
            "Write the document requested below in its usual form (a CV lists facts in clear sections; a letter has "
            "the usual parts), not a chat reply. Use Markdown: a # title, ## section headings, bullet lists and short "
            "lines. No essay paragraphs and no conclusion section. "
        )
    else:
        rules = (
            "Write the COMPLETE document requested below, not a chat reply or an outline. "
            "Use a descriptive Markdown title, substantial sections, full paragraphs, "
            "and a conclusion. Cover each named person or topic in depth. "
        )
    if has_context:
        rules += (
            "Take the facts (names, dates, contacts, experience, figures) from the CONTEXT below: the conversation "
            "so far and the user's attached documents. Never invent facts about a person or an organisation; where "
            "something needed is missing, write a short placeholder in square brackets, such as [phone number]. "
        )
    if two_column:
        rules += (
            "Lay the page out in two columns. First write the LEFT column: short items only (for a CV: contact "
            "details, skills, languages, education, interests), as ## headings with bullet lists. Then a line "
            f"containing exactly {TWO_COLUMN_MARKER}. Then the RIGHT column: start with a # heading (for a CV, the "
            "person's name) and a one-line role, then the main sections (profile, experience, projects…). "
        )
    return rules + (
        "Do not claim to have generated a file, include a download link, or append a sign-off. "
        "Return only the document content."
    )


async def create_from_prompt(
    prompt: str, *, format: str = "pdf", provider: str = "gemini",
    model: str | None = None, response_language: str | None = "auto", context: str | None = None,
) -> dict:
    """Draft the requested document and export it. `context` (the conversation and the user's
    attached documents) is what it's written from; the layout ("left and right", "two columns",
    "sidebar") comes from the request's wording."""
    fmt = format.lower().strip()
    if fmt not in ("pdf", "docx", "md"):
        raise ValueError("Choose PDF, Word, or Markdown for a drafted document.")
    short_form = bool(SHORT_FORM.search(prompt))
    two_column = bool(TWO_COLUMN.search(prompt)) and fmt != "md"
    context = (context or "").strip()
    writer = provider_factory.get(provider, model=model)
    language = resolve_reply_language(prompt, response_language)
    message = _instructions(short_form, two_column, bool(context)) + "\n\nRequest: " + prompt.strip()
    if context:
        message += "\n\nCONTEXT:\n" + context
    result = await writer.ask(message=message, mode="document", use_tools=False, response_language=language)
    content = re.sub(r"\[DOCUMENT_GENERATED\][\s\S]*?\[/DOCUMENT_GENERATED\]", "", result.get("answer", "")).strip()
    minimum = 150 if short_form else 700
    if len(content) < minimum and not short_form:
        expanded = await writer.ask(
            message=(
                "Expand this draft into a complete document with detailed sections and full paragraphs. "
                "Keep the requested language and factual scope. Return only the document.\n\n"
                f"Original request: {prompt.strip()}\n\nDraft:\n{content}"
            ),
            mode="document", use_tools=False, response_language=language,
        )
        content = (expanded.get("answer") or "").strip()
    if len(content) < minimum:
        raise ValueError("The draft was too short to create a useful document. Please try again with a narrower topic.")
    layout = "two-column" if two_column and TWO_COLUMN_MARKER in content else "standard"
    # A CV, a letter or a form is the user's own paper: no "Sastra AI Document" banner on it.
    plain = short_form or layout == "two-column"
    title = doc_generator._clean_or_extract_title("", content.split(TWO_COLUMN_MARKER)[-1] if layout == "two-column" else content)
    if fmt == "pdf":
        meta = await run_in_threadpool(lambda: doc_generator.generate_pdf(title, content, layout=layout, plain=plain))
    elif fmt == "docx":
        meta = await run_in_threadpool(lambda: doc_generator.generate_docx(title, content, layout=layout, plain=plain))
    else:
        meta = await run_in_threadpool(doc_generator.generate_markdown, title, content)
    return meta
