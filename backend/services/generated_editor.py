"""Open a generated document as an editable Files workspace draft."""

import tempfile
from pathlib import Path

from services import doc_generator as doc_module


def editable_pdf_bytes(path: Path, fmt: str, title: str) -> bytes:
    if fmt == "pdf":
        return path.read_bytes()
    if fmt == "docx":
        import docx

        source = docx.Document(path)
        content = "\n\n".join(p.text for p in source.paragraphs if p.text.strip())
    elif fmt in ("md", "csv"):
        content = path.read_text(encoding="utf-8")
        if fmt == "md" and content.startswith("---\n"):
            _, _, content = content.partition("\n---\n")
    else:
        raise ValueError("This file format cannot be opened in the editor.")
    if not content.strip():
        raise ValueError("This document has no text to edit.")
    with tempfile.TemporaryDirectory() as folder:
        output = Path(folder) / "editable.pdf"
        if doc_module.CHROME_BIN:
            doc_module.doc_generator._generate_pdf_chrome(output, title, content, "Sastra AI", "Editable document")
        else:
            doc_module.doc_generator._generate_pdf_reportlab(output, title, content, "Sastra AI", "Editable document")
        return output.read_bytes()
