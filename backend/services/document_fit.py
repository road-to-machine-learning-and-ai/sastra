"""Fit a long document into the model's context without silently dropping its end.

A document that fits is sent whole. A longer one is cut into sections, and the sections most
relevant to the user's question are kept (the opening section always), in the document's own
order, with "[…]" where text was skipped. A question with no specific terms ("summarise this")
gets sections spread evenly across the whole document instead of only its beginning.
"""
from __future__ import annotations

import re

SECTION_CHARS = 1500
GAP = "\n\n[…]\n\n"
STOP_WORDS = {
    "the", "and", "for", "this", "that", "what", "does", "about", "with", "from", "document", "file",
    "please", "summarize", "summarise", "summary", "explain", "tell", "say", "says", "into", "translate",
}
KHMER_STOP = ("ឯកសារ", "នេះ", "សូម", "សង្ខេប", "ពន្យល់", "អំពី", "តើ", "អ្វី", "ប្រាប់", "និង", "ដែល", "ខ្ញុំ")


def sections(text: str, size: int = SECTION_CHARS) -> list[str]:
    """Paragraph-aligned sections of about `size` characters (a longer paragraph is split)."""
    out: list[str] = []
    current = ""
    for para in re.split(r"\n\s*\n", text):
        while len(para) > size:
            out.extend([current] if current else [])
            current = ""
            out.append(para[:size])
            para = para[size:]
        if current and len(current) + len(para) + 2 > size:
            out.append(current)
            current = para
        else:
            current = f"{current}\n\n{para}" if current else para
    if current:
        out.append(current)
    return [s for s in out if s.strip()]


def query_terms(question: str) -> set[str]:
    """Latin words and Khmer character trigrams (Khmer has no spaces between words)."""
    lower = question.casefold()
    terms = {w for w in re.findall(r"[^\W\d_]{3,}", lower) if w not in STOP_WORDS and not re.search(r"[ក-៿]", w)}
    khmer = question
    for word in KHMER_STOP:
        khmer = khmer.replace(word, " ")
    for run in re.findall(r"[ក-៿]+", khmer):
        terms.update(run[i:i + 3] for i in range(len(run) - 2))
    return terms


def fit_document(text: str, room: int, question: str) -> tuple[str, bool]:
    """(text to send, whether parts were left out)."""
    if len(text) <= room:
        return text, False
    parts = sections(text)
    terms = query_terms(question)
    scores = [sum(1 for t in terms if t in part.casefold()) for part in parts]
    chosen = {0}
    used = len(parts[0]) + len(GAP)
    if any(scores[1:]):
        order = sorted(range(1, len(parts)), key=lambda i: (-scores[i], i))
    else:
        # No specific terms: spread the picks evenly through the document.
        step = max(1, round((len(parts) - 1) / max(1, (room // SECTION_CHARS) - 1)))
        order = list(range(step, len(parts), step)) + [i for i in range(1, len(parts)) if i % step]
    for i in order:
        cost = len(parts[i]) + len(GAP)
        if used + cost > room:
            continue
        chosen.add(i)
        used += cost
    out = ""
    previous = -1
    for i in sorted(chosen):
        if out:
            out += "\n\n" if i == previous + 1 else GAP
        out += parts[i]
        previous = i
    if previous < len(parts) - 1:
        out += GAP.rstrip()
    return out, True
