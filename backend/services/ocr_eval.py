"""Character error rate (CER) for OCR results against a correct transcription."""
from __future__ import annotations

import re

from services.khmer_text import normalize_khmer

_IGNORED = re.compile(r"[\s\u200b\u200c\u200d\ufeff]+")


def comparable(text: str) -> str:
    """Text as compared: Khmer in standard order, with spaces and zero-width spaces removed
    (Khmer spacing varies between writers and is not what OCR accuracy is about)."""
    return _IGNORED.sub("", normalize_khmer(text or ""))


def edit_distance(a: str, b: str) -> int:
    """Levenshtein distance: insertions, deletions and substitutions, one character each."""
    if len(a) < len(b):
        a, b = b, a
    previous = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        current = [i]
        for j, cb in enumerate(b, 1):
            current.append(min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (ca != cb)))
        previous = current
    return previous[-1]


def character_error_rate(predicted: str, reference: str) -> float:
    """Errors per character of the reference: 0.0 is perfect, 0.05 is 5 errors per 100 characters."""
    ref, pred = comparable(reference), comparable(predicted)
    if not ref:
        return 0.0 if not pred else 1.0
    return edit_distance(pred, ref) / len(ref)
