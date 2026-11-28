"""Draft a complete document before exporting it."""

import re
from starlette.concurrency import run_in_threadpool

from providers.factory import provider_factory
from prompts.builder import resolve_reply_language
from services.doc_generator import doc_generator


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


async def create_from_prompt(
    prompt: str, *, format: str = "pdf", provider: str = "gemini",
    model: str | None = None, response_language: str | None = "auto",
) -> dict:
    fmt = format.lower().strip()
    if fmt not in ("pdf", "docx", "md"):
        raise ValueError("Choose PDF, Word, or Markdown for a drafted document.")
    writer = provider_factory.get(provider, model=model)
    language = resolve_reply_language(prompt, response_language)
    result = await writer.ask(
        message=(
            "Write the COMPLETE document requested below, not a chat reply or an outline. "
            "Use a descriptive Markdown title, substantial sections, full paragraphs, "
            "and a conclusion. Cover each named person or topic in depth. "
            "Do not claim to have generated a file, include a download link, or append a sign-off. "
            "Return only the document content.\n\nRequest: " + prompt.strip()
        ),
        mode="document",
        use_tools=False,
        response_language=language,
    )
    content = re.sub(r"\[DOCUMENT_GENERATED\][\s\S]*?\[/DOCUMENT_GENERATED\]", "", result.get("answer", "")).strip()
    if len(content) < 700:
        expanded = await writer.ask(
            message=(
                "Expand this draft into a complete document with detailed sections and full paragraphs. "
                "Keep the requested language and factual scope. Return only the document.\n\n"
                f"Original request: {prompt.strip()}\n\nDraft:\n{content}"
            ),
            mode="document", use_tools=False, response_language=language,
        )
        content = (expanded.get("answer") or "").strip()
    if len(content) < 700:
        raise ValueError("The draft was too short to create a useful document. Please try again with a narrower topic.")
    title = doc_generator._clean_or_extract_title("", content)
    if fmt == "pdf":
        meta = await run_in_threadpool(doc_generator.generate_pdf, title, content)
    elif fmt == "docx":
        meta = await run_in_threadpool(doc_generator.generate_docx, title, content)
    else:
        meta = await run_in_threadpool(doc_generator.generate_markdown, title, content)
    return meta
