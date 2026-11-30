"""Clean up Khmer text that came out of OCR so it searches, copies and edits correctly.

Vision models sometimes return Khmer whose characters are in a non-standard order (a vowel
typed before the subscript consonant, ំ before its vowel), with deprecated characters, or
with stray zero-width spaces inside a syllable. These look almost right on screen but break
search, spell-checking and copy-paste. normalize_khmer() fixes only those unambiguous cases;
text that is already in standard order comes back unchanged.
"""
from __future__ import annotations

import re

COENG = "\u17d2"
ZWSP = "\u200b"
_BASE = re.compile(r"[\u1780-\u17b3]")  # consonants and independent vowels
# Marks written before the vowel: robat and the register shifters (coeng pairs are handled apart).
_PRE = {"\u17c9", "\u17ca", "\u17cc"}
_VOWELS = {chr(c) for c in range(0x17B6, 0x17C6)}
_SIGNS = {chr(c) for c in (0x17C6, 0x17C7, 0x17C8, 0x17CB, 0x17CD, 0x17CE, 0x17CF, 0x17D0, 0x17D1, 0x17D3, 0x17DD)}
_KHMER = re.compile(r"[\u1780-\u17ff]")
_MARK = "[\u17b6-\u17d3\u17dd]"
# Two-part vowels that have their own single character.
_SPLIT_VOWELS = (("\u17c1\u17b6", "\u17c4"), ("\u17c1\u17b8", "\u17be"))
_THAI_LAO = re.compile(r"[\u0e00-\u0eff]")


def _is_base(ch: str) -> bool:
    return bool(_BASE.match(ch))


def _cluster(text: str, i: int) -> tuple[str, int]:
    """The syllable cluster starting at base character text[i], in standard order, and where it ends."""
    pre: list[str] = []
    vowels: list[str] = []
    signs: list[str] = []
    j = i + 1
    while j < len(text):
        ch = text[j]
        if ch == COENG and j + 1 < len(text) and _is_base(text[j + 1]):
            pre.append(ch + text[j + 1])
            j += 2
        elif ch in _PRE or ch == COENG:
            pre.append(ch)
            j += 1
        elif ch in _VOWELS:
            if not (vowels and vowels[-1] == ch):  # a doubled vowel is a typo
                vowels.append(ch)
            j += 1
        elif ch in _SIGNS:
            if not (signs and signs[-1] == ch):
                signs.append(ch)
            j += 1
        else:
            break
    cluster = text[i] + "".join(pre) + "".join(vowels) + "".join(signs)
    for split, joined in _SPLIT_VOWELS:
        cluster = cluster.replace(split, joined)
    return cluster, j


def normalize_khmer(text: str) -> str:
    if not text or not _KHMER.search(text):
        return text
    text = text.replace("\ufeff", "")
    # Deprecated characters -> their standard spelling; the invisible inherent vowels go.
    text = text.replace("\u17a3", "\u17a2").replace("\u17a4", "\u17a2\u17b6")
    text = re.sub("[\u17b4\u17b5]", "", text)
    # Zero-width spaces: never inside a syllable, never doubled, never next to a real space.
    text = re.sub(f"{ZWSP}+(?={_MARK}|{COENG})", "", text)
    text = re.sub(f"(?<={COENG}){ZWSP}+", "", text)
    text = re.sub(f"{ZWSP}{{2,}}", ZWSP, text)
    text = re.sub(rf"(?<=\s){ZWSP}|{ZWSP}(?=\s)", "", text)
    text = "\n".join(line.strip(ZWSP) for line in text.split("\n"))

    out: list[str] = []
    i = 0
    while i < len(text):
        if _is_base(text[i]):
            cluster, i = _cluster(text, i)
            out.append(cluster)
        else:
            out.append(text[i])
            i += 1
    return "".join(out)


def thai_lao_words(text: str) -> list[str]:
    """Words in Khmer text that contain Thai or Lao letters (a common OCR look-alike mistake)."""
    if not text or not _KHMER.search(text):
        return []
    return [word for word in text.split() if _THAI_LAO.search(word)]
