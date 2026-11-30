"""Turn corrected Files documents into Khmer OCR test and training data.

Only documents whose owners turned on "Help improve Khmer reading" and then corrected the
AI's transcription are used. Each page becomes one sample: the page exactly as the AI is sent it
(an image, or a one-page PDF), the owner's corrected text (the right answer) and the AI's
original reading. Run it on the server (the files and database are there):

    python -m ocr_dataset data/ocr_dataset
    python -m ocr_dataset data/ocr_dataset --gcs-prefix gs://my-bucket/sastra-ocr

into a new or empty folder, which gets:
    test/            about a fifth of the documents, never used for training. Score the OCR on them:
                     python -m ocr_benchmark data/ocr_dataset/test
    train/           the rest.
    manifest.jsonl   one line per page: its set, and how far the AI's reading was from the
                     correction (character error rate).
    tuning.jsonl     with --gcs-prefix: the train pages as supervised-tuning examples for a Gemini
                     model on Google Cloud. Upload train/ to <prefix>/train/, then start a tuning job
                     with this file. Each example is the same request the app sends (the page and
                     the transcription instructions) with the corrected page as the answer.
A document stays whole in one set, so a page that is tested on is never trained on.
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import sys
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from services import workspace_files
from services.ocr_eval import character_error_rate
from services.workspace_content import ALIGNS, BLOCK_TYPES, ORIENTATIONS, PAPER_SIZES_MM, TYPE_STYLES, html_to_text

TEST_SHARE = 0.2
EXTENSIONS = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "application/pdf": ".pdf"}


def which_set(file_id: str, test_share: float = TEST_SHARE) -> str:
    """The same set for a document every time (from its id), so test pages never become training pages."""
    return "test" if int(hashlib.sha256(file_id.encode()).hexdigest()[:8], 16) % 1000 < test_share * 1000 else "train"


def page_text(page: Dict[str, Any]) -> str:
    """A stored page's plain text, block by block (table cells one per line), as the benchmark reads it."""
    lines: List[str] = []
    for block in page.get("blocks") or []:
        table = block.get("table")
        if table:
            lines.extend(html_to_text(c.get("html") or "") for row in table.get("rows") or [] for c in row if not c.get("covered"))
        else:
            lines.append(html_to_text(block.get("html") or ""))
    return "\n".join(lines)


def model_block(block: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """A stored block -> the block the AI returns for it (workspace_ai.BLOCK_SCHEMA), or None when
    it has no position on the page (e.g. added by hand), which the AI's answer needs."""
    box = block.get("box")
    if not (isinstance(box, list) and len(box) == 4 and all(isinstance(v, (int, float)) for v in box)):
        return None
    x, y, w, h = box
    btype = block.get("type") if block.get("type") in BLOCK_TYPES else "body"
    style = block.get("style") or {}
    size_px = style.get("fontSize") or TYPE_STYLES[btype]["fontSize"]
    rows: List[List[Dict[str, Any]]] = []
    table = block.get("table") if btype == "table" else None
    for row in (table or {}).get("rows") or []:
        cells = []
        for cell in row:
            if cell.get("covered"):
                continue
            out: Dict[str, Any] = {"text": html_to_text(cell.get("html") or "")}
            for key in ("colspan", "rowspan"):
                if (cell.get(key) or 1) > 1:
                    out[key] = cell[key]
            if cell.get("header"):
                out["header"] = True
            cells.append(out)
        rows.append(cells)
    return {
        "type": btype,
        "text": "" if table else html_to_text(block.get("html") or ""),
        "rows": rows,
        "uncertain": [],  # the owner checked the text
        "align": style.get("align") if style.get("align") in ALIGNS else "left",
        "font_size": round(size_px * 3 / 4, 1),
        "bold": (style.get("fontWeight") or 400) >= 600,
        "box_2d": [round(y * 1000), round(x * 1000), round((y + h) * 1000), round((x + w) * 1000)],
    }


def model_page(page: Dict[str, Any], paper: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """A corrected page as the AI's answer (workspace_ai.PAGE_SCHEMA), or None if a block has no position."""
    blocks = [model_block(b) for b in page.get("blocks") or []]
    if any(b is None for b in blocks):
        return None
    paper = paper or {}
    return {
        "paper_size": paper.get("size") if paper.get("size") in PAPER_SIZES_MM else "A4",
        "orientation": paper.get("orientation") if paper.get("orientation") in ORIENTATIONS else "portrait",
        "blocks": blocks,
    }


def export(
    files: List[Dict[str, Any]],
    out: Path,
    *,
    gcs_prefix: str = "",
    test_share: float = TEST_SHARE,
    read: Callable[[str], bytes] = workspace_files.read_original,
) -> Dict[str, int]:
    """Write the samples of `files` (ocr_dataset's training_files) into `out`; returns counts."""
    from services.workspace_ai import transcription_prompt

    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} isn't empty: export into a new folder, so nothing from an earlier export "
                         "(e.g. a document whose owner has since said no) is left in it.")
    for name in ("test", "train"):
        (out / name).mkdir(parents=True, exist_ok=True)
    counts = {"documents": 0, "test": 0, "train": 0, "tuning": 0}
    manifest, tuning = [], []
    prefix = gcs_prefix.rstrip("/")
    for f in files:
        try:
            parts = workspace_files.split_pages(read(f["storage_path"]), f["mime_type"])
        except Exception as e:  # a missing or unreadable original: skip the document
            print(f"Skipping {f['id']}: {e}", file=sys.stderr)
            continue
        pages, ai_pages = f["content"].get("pages") or [], f["ai_content"].get("pages") or []
        which = which_set(f["id"], test_share)
        counts["documents"] += 1
        for i, part in enumerate(parts[:len(pages)]):
            corrected = page_text(pages[i])
            if not corrected.strip():
                continue
            ai_text = page_text(ai_pages[i]) if i < len(ai_pages) else ""
            name = f"{f['id']}-p{i + 1}"
            image = name + EXTENSIONS.get(part.mime_type, ".bin")
            (out / which / image).write_bytes(part.data)
            (out / which / f"{name}.txt").write_text(corrected + "\n", encoding="utf-8")
            (out / which / f"{name}.ai.txt").write_text(ai_text + "\n", encoding="utf-8")
            counts[which] += 1
            manifest.append({
                "sample": f"{which}/{image}", "document": f["id"], "page": i + 1, "set": which,
                "ai_cer": round(character_error_rate(ai_text, corrected), 4),
            })
            answer = model_page(pages[i], f["content"].get("paper"))
            if which == "train" and prefix and answer is not None:
                tuning.append({"contents": [
                    {"role": "user", "parts": [
                        {"fileData": {"mimeType": part.mime_type, "fileUri": f"{prefix}/train/{image}"}},
                        {"text": transcription_prompt(i + 1, len(parts))},
                    ]},
                    {"role": "model", "parts": [{"text": json.dumps(answer, ensure_ascii=False)}]},
                ]})
    with open(out / "manifest.jsonl", "w", encoding="utf-8") as fh:
        fh.writelines(json.dumps(m, ensure_ascii=False) + "\n" for m in manifest)
    if prefix:
        with open(out / "tuning.jsonl", "w", encoding="utf-8") as fh:
            fh.writelines(json.dumps(t, ensure_ascii=False) + "\n" for t in tuning)
        counts["tuning"] = len(tuning)
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("out", type=Path, help="a new or empty folder")
    parser.add_argument("--gcs-prefix", default="", help="gs://bucket/folder the train/ pages will be uploaded to (writes tuning.jsonl)")
    parser.add_argument("--test-share", type=float, default=TEST_SHARE, help="share of documents kept for testing (default 0.2)")
    args = parser.parse_args()
    if args.gcs_prefix and not args.gcs_prefix.startswith("gs://"):
        parser.error("--gcs-prefix must start with gs://")
    from services.workspace_store import workspace_repo

    files = asyncio.run(workspace_repo.training_files())
    counts = export(files, args.out, gcs_prefix=args.gcs_prefix, test_share=args.test_share)
    print(
        f"{counts['documents']} documents: {counts['train']} training pages, {counts['test']} test pages"
        + (f", {counts['tuning']} tuning examples" if args.gcs_prefix else "")
        + f"\nScore the OCR on the test pages: python -m ocr_benchmark {args.out / 'test'}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
