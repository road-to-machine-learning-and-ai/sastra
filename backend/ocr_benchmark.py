"""Measure Khmer OCR accuracy on your own samples.

Put each sample next to its correct transcription in one folder:

    samples/letter-01.jpg   samples/letter-01.txt
    samples/form-02.pdf     samples/form-02.txt

then run (GEMINI_API_KEY must be set, as for the app):

    python -m ocr_benchmark samples/
    python -m ocr_benchmark samples/ --model gemini-3.8-flash --json results.json

Each file goes through the same pipeline as a Files upload (page clean-up, transcription,
Khmer clean-up). The score is the character error rate (CER): errors per 100 characters of
the correct text, ignoring spaces. Run it before and after changing the model or the prompt.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import logging
import sys
from pathlib import Path

from config import settings
from services import workspace_ai, workspace_files
from services.ocr_eval import character_error_rate
from services.workspace_content import html_to_text

SAMPLE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".pdf"}


def content_text(content: dict) -> tuple[str, int]:
    """(plain text of a transcription, number of words flagged as uncertain)."""
    lines, flagged = [], 0
    for page in content.get("pages", []):
        for block in page.get("blocks", []):
            flagged += len(block.get("uncertain") or [])
            if block.get("table"):
                lines.extend(html_to_text(c["html"]) for row in block["table"]["rows"] for c in row if not c.get("covered"))
            else:
                lines.append(html_to_text(block.get("html", "")))
    return "\n".join(lines), flagged


async def transcribe(path: Path) -> dict:
    data = path.read_bytes()
    info = workspace_files.inspect_upload(data)
    parts = workspace_files.split_pages(data, info.mime_type)
    results = [await workspace_ai._transcribe_with_retry(part, i + 1, len(parts)) for i, part in enumerate(parts)]
    return workspace_ai.build_content(parts, results, info.mime_type == "application/pdf")


async def run(folder: Path, json_path: Path | None) -> int:
    samples = sorted(p for p in folder.iterdir() if p.suffix.lower() in SAMPLE_TYPES and p.with_suffix(".txt").exists())
    if not samples:
        print(f"No samples with a matching .txt file in {folder}", file=sys.stderr)
        return 1
    print(f"Model: {settings.transcription_model_name}   Samples: {len(samples)}\n")
    rows, total_errors, total_chars = [], 0.0, 0
    for path in samples:
        reference = path.with_suffix(".txt").read_text(encoding="utf-8")
        try:
            text, flagged = content_text(await transcribe(path))
            cer = character_error_rate(text, reference)
            error = None
        except Exception as e:  # one bad sample shouldn't stop the run
            text, flagged, cer, error = "", 0, 1.0, str(getattr(e, "message", e))
        chars = len("".join(reference.split()))
        total_errors += cer * chars
        total_chars += chars
        rows.append({"file": path.name, "cer": round(cer, 4), "characters": chars, "flagged": flagged, "error": error, "text": text})
        print(f"{path.name:40} CER {cer:6.1%}   flagged {flagged:3}" + (f"   FAILED: {error}" if error else ""))
    overall = total_errors / total_chars if total_chars else 0.0
    print(f"\nOverall CER (weighted by length): {overall:.1%}")
    if json_path:
        json_path.write_text(json.dumps({"model": settings.transcription_model_name, "overall_cer": overall, "samples": rows}, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Details written to {json_path}")
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Measure Khmer OCR accuracy (character error rate) on labelled samples")
    parser.add_argument("folder", type=Path, help="Folder of images/PDFs, each with a .txt of its correct text")
    parser.add_argument("--model", help="Gemini model to test (default: TRANSCRIPTION_MODEL or GEMINI_MODEL)")
    parser.add_argument("--json", type=Path, help="Also write per-sample results and transcriptions to this file")
    args = parser.parse_args()
    logging.basicConfig(level=logging.WARNING)
    if args.model:
        settings.transcription_model = args.model
    sys.exit(asyncio.run(run(args.folder, args.json)))


if __name__ == "__main__":
    main()
