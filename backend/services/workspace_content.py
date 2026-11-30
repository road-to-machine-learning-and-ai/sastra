"""Pure helpers for workspace content (WorkspaceContent / Page / Block JSON).

- sanitize_html: the server-side whitelist for block html (mirrors the editor's).
- normalize_table_grid / table_from_model_rows: table blocks as a full grid.
- choose_paper / convert_page_blocks: Gemini's raw transcription -> the new
  paper and contract blocks (with spacing and indents measured from the boxes).
- detect_script / html_to_text / count_words: kept in step with the editor
  (frontend/src/features/workspace/editor/blocks.ts) so both sides agree.
- content_to_markdown: blocks -> markdown for the document exporters.
"""
import math
import re
import secrets
from collections import Counter
from html.parser import HTMLParser
from typing import Any, Dict, Iterable, List, Optional, Sequence, Set, Tuple

from services.khmer_text import normalize_khmer, thai_lao_words

BLOCK_TYPES = ("title", "heading", "body", "caption", "list_item", "table")
ALIGNS = ("left", "center", "right", "justify")

MAX_TABLE_ROWS = 100
MAX_TABLE_COLS = 20

# Paper sizes in mm (portrait). Sizes on the paper are CSS px at 96 dpi.
PAPER_SIZES_MM: Dict[str, Tuple[float, float]] = {
    "A3": (297.0, 420.0),
    "A4": (210.0, 297.0),
    "A5": (148.0, 210.0),
    "B5": (176.0, 250.0),
    "Letter": (215.9, 279.4),
    "Legal": (215.9, 355.6),
}
ORIENTATIONS = ("portrait", "landscape")
PX_PER_MM = 96 / 25.4
DEFAULT_MARGIN_MM = 18
NARROW_MARGIN_MM = 12
DEFAULT_PAPER: Dict[str, Any] = {"size": "A4", "orientation": "portrait", "margin": DEFAULT_MARGIN_MM}

# Same defaults the editor applies (TYPE_DEFAULTS in blocks.ts).
TYPE_STYLES: Dict[str, Dict[str, Any]] = {
    "title": {"fontSize": 26, "fontWeight": 700, "italic": False, "lineHeight": 1.4},
    "heading": {"fontSize": 20, "fontWeight": 600, "italic": False, "lineHeight": 1.5},
    "body": {"fontSize": 15, "fontWeight": 400, "italic": False, "lineHeight": 1.65},
    "caption": {"fontSize": 13, "fontWeight": 400, "italic": True, "lineHeight": 1.6},
    "list_item": {"fontSize": 15, "fontWeight": 400, "italic": False, "lineHeight": 1.65},
    "table": {"fontSize": 14, "fontWeight": 400, "italic": False, "lineHeight": 1.45},
}


def escape_text(text: str) -> str:
    """Escape a text node the way the editor does (& < > ")."""
    return (
        text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    )


# ---------------------------------------------------------------- sanitising

SIMPLE_TAGS = {"b", "strong", "i", "em", "u"}
# Elements whose content is code or hidden, not text: dropped together with the tag.
DROP_CONTENT_TAGS = {"script", "style", "template", "noscript", "iframe", "object", "svg", "math"}
SAFE_COLOR = re.compile(r"^(#[0-9a-fA-F]{3,8}|rgba?\(\s*[\d.\s,%]+\))$")
ALLOWED_STYLE_PROPS = ("color", "background-color")
MAX_NESTING = 64


def _safe_span_style(style: str) -> str:
    kept: Dict[str, str] = {}
    for decl in style.split(";"):
        prop, sep, value = decl.partition(":")
        if not sep:
            continue
        prop, value = prop.strip().lower(), value.strip()
        if prop in ALLOWED_STYLE_PROPS and SAFE_COLOR.match(value):
            kept[prop] = value
    return "; ".join(f"{p}: {kept[p]}" for p in ALLOWED_STYLE_PROPS if p in kept)


class _Sanitizer(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out: List[str] = []
        # Open elements: (tag, emitted). Unemitted spans/unknown tags still need
        # tracking so their end tags close the right thing.
        self.stack: List[Tuple[str, bool]] = []
        self.drop_depth = 0

    def handle_starttag(self, tag, attrs):
        if self.drop_depth:
            if tag in DROP_CONTENT_TAGS:
                self.drop_depth += 1
            return
        if tag in DROP_CONTENT_TAGS:
            self.drop_depth = 1
            return
        if tag == "br":
            self.out.append("<br>")
            return
        if len(self.stack) >= MAX_NESTING:
            return
        if tag in SIMPLE_TAGS:
            self.out.append(f"<{tag}>")
            self.stack.append((tag, True))
        elif tag == "span":
            style = _safe_span_style(dict(attrs).get("style") or "")
            if style:
                self.out.append(f'<span style="{style}">')
            self.stack.append(("span", bool(style)))
        # Any other tag is dropped; its text is kept.

    def handle_startendtag(self, tag, attrs):
        if self.drop_depth:
            return
        if tag == "br":
            self.out.append("<br>")
        # Self-closing anything else has no text to keep.

    def handle_endtag(self, tag):
        if self.drop_depth:
            if tag in DROP_CONTENT_TAGS:
                self.drop_depth -= 1
            return
        if tag not in SIMPLE_TAGS and tag != "span":
            return
        if not any(t == tag for t, _ in self.stack):
            return
        while self.stack:
            t, emitted = self.stack.pop()
            if emitted:
                self.out.append(f"</{t}>")
            if t == tag:
                break

    def handle_data(self, data):
        if not self.drop_depth:
            self.out.append(escape_text(data))

    def result(self) -> str:
        self.close()
        while self.stack:
            t, emitted = self.stack.pop()
            if emitted:
                self.out.append(f"</{t}>")
        return "".join(self.out)


def sanitize_html(value: str) -> str:
    """Keep b strong i em u br, and span with color/background-color (#hex or rgb()).

    Everything else is removed: script/style elements with their content, other
    tags (their text is kept), every attribute except a span's safe style,
    comments and declarations.
    """
    if not value:
        return ""
    parser = _Sanitizer()
    parser.feed(value)
    return parser.result()


class _TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: List[str] = []
        self.drop_depth = 0

    def handle_starttag(self, tag, attrs):
        if tag in DROP_CONTENT_TAGS:
            self.drop_depth += 1
        elif tag == "br" and not self.drop_depth:
            self.parts.append("\n")

    def handle_startendtag(self, tag, attrs):
        if tag == "br" and not self.drop_depth:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in DROP_CONTENT_TAGS and self.drop_depth:
            self.drop_depth -= 1

    def handle_data(self, data):
        if not self.drop_depth:
            self.parts.append(data)


def html_to_text(value: str) -> str:
    if not value:
        return ""
    p = _TextExtractor()
    p.feed(value)
    p.close()
    return "".join(p.parts)


# ---------------------------------------------------------------- script / words

_KHMER = re.compile(r"[ក-៿]")
_LATIN = re.compile(r"[A-Za-zÀ-ÿ]")


def detect_script(text: str) -> str:
    """"khmer" | "latin" | "mixed" from Unicode ranges (same rule as the editor)."""
    khmer = len(_KHMER.findall(text or ""))
    latin = len(_LATIN.findall(text or ""))
    if khmer and latin:
        if khmer >= latin * 4:
            return "khmer"
        if latin >= khmer * 4:
            return "latin"
        return "mixed"
    return "latin" if latin else "khmer"


def table_cells(block: Dict[str, Any]) -> List[Dict[str, Any]]:
    """The drawn (not covered) cells of a table block, row by row; [] for other blocks."""
    table = block.get("table") if isinstance(block, dict) else None
    rows = table.get("rows") if isinstance(table, dict) else None
    if not isinstance(rows, list):
        return []
    return [
        cell for row in rows if isinstance(row, list)
        for cell in row if isinstance(cell, dict) and not cell.get("covered")
    ]


def block_htmls(block: Dict[str, Any]) -> List[str]:
    """Every piece of html in a block: its own html, then its table cells'."""
    out = [block.get("html") or ""] if isinstance(block.get("html"), str) else []
    out += [c.get("html") for c in table_cells(block) if isinstance(c.get("html"), str)]
    return out


def count_words(content: Optional[Dict[str, Any]]) -> int:
    """Whitespace-separated runs. Khmer has no spaces between words, only between
    phrases, so for Khmer this counts phrases — the same number the editor shows.
    Table cells count; shapes don't."""
    if not content:
        return 0
    n = 0
    for page in content.get("pages") or []:
        for block in page.get("blocks") or []:
            if isinstance(block, dict):
                for html in block_htmls(block):
                    n += len(html_to_text(html).split())
    return n


# ---------------------------------------------------------------- transcription -> blocks

def _number(v: Any) -> Optional[float]:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    v = float(v)
    return v if math.isfinite(v) else None


def convert_box(box_2d: Any) -> Optional[List[float]]:
    """Gemini's [ymin, xmin, ymax, xmax] on 0..1000 -> [x, y, w, h] on 0..1, or None."""
    if not isinstance(box_2d, (list, tuple)) or len(box_2d) != 4:
        return None
    nums = [_number(v) for v in box_2d]
    if any(v is None for v in nums):
        return None
    ymin, xmin, ymax, xmax = (min(max(v, 0.0), 1000.0) / 1000.0 for v in nums)
    if ymin > ymax:
        ymin, ymax = ymax, ymin
    if xmin > xmax:
        xmin, xmax = xmax, xmin
    w, h = xmax - xmin, ymax - ymin
    if w <= 0 or h <= 0:
        return None
    return [round(xmin, 4), round(ymin, 4), round(w, 4), round(h, 4)]


def _alignment(box: Optional[List[float]]) -> str:
    """Centre a narrow block that sits on the page's vertical centre line."""
    if box:
        x, _, w, _ = box
        if w < 0.7 and abs((x + w / 2) - 0.5) < 0.04:
            return "center"
    return "left"


def new_block_id(seen: Set[str]) -> str:
    while True:
        bid = "b" + secrets.token_hex(5)
        if bid not in seen:
            seen.add(bid)
            return bid


def text_to_html(text: str) -> str:
    return escape_text(text).replace("\n", "<br>")


def _clean_text(value: Any) -> str:
    """Model text -> clean text: unified line breaks, Khmer in standard character order."""
    if not isinstance(value, str):
        return ""
    return normalize_khmer(value.replace("\r\n", "\n").replace("\r", "\n").strip())


MAX_UNCERTAIN_PER_BLOCK = 30
MAX_UNCERTAIN_LENGTH = 100


def uncertain_words(raw: Any, text: str) -> List[str]:
    """The words the model wasn't sure it read correctly, kept only when they really occur in
    the block's text (so the editor can highlight them), plus any Thai/Lao look-alikes in
    Khmer text. Duplicates removed, order kept."""
    found: List[str] = []
    candidates = raw if isinstance(raw, list) else []
    for word in [*candidates, *thai_lao_words(text)]:
        if not isinstance(word, str):
            continue
        word = _clean_text(word)
        if word and len(word) <= MAX_UNCERTAIN_LENGTH and word in text and word not in found:
            found.append(word)
        if len(found) >= MAX_UNCERTAIN_PER_BLOCK:
            break
    return found


def _span(value: Any, limit: int) -> int:
    """A colspan / rowspan from the model or a request: an integer in 1..limit (default 1)."""
    n = _number(value)
    if n is None:
        return 1
    return int(min(max(round(n), 1), max(limit, 1)))


# ---------------------------------------------------------------- tables

class TableError(ValueError):
    """A table grid that can't be saved (the message is shown to the user)."""


def normalize_table_grid(rows: Sequence[Sequence[Dict[str, Any]]]) -> List[List[Dict[str, Any]]]:
    """A full-grid table from a save request -> the stored grid.

    Every row must have the same number of cells (max 100 x 20) and every span
    must stay inside the grid without overlapping another cell's span. Covered
    positions are recomputed from the spans: a position inside a span is stored
    as {"html": "", "covered": True}; a position marked covered that no span
    reaches becomes an ordinary empty cell. Cell html is sanitised; the stored
    cell keeps only html, colspan/rowspan (when > 1), covered and header (when true).
    """
    nrows = len(rows)
    if nrows == 0:
        raise TableError("A table needs at least one row.")
    ncols = len(rows[0])
    if ncols == 0:
        raise TableError("A table row needs at least one cell.")
    if any(len(r) != ncols for r in rows):
        raise TableError("Every table row must have the same number of cells (covered cells included).")
    if nrows > MAX_TABLE_ROWS or ncols > MAX_TABLE_COLS:
        raise TableError(f"A table can have at most {MAX_TABLE_ROWS} rows and {MAX_TABLE_COLS} columns.")

    owner: List[List[Optional[Tuple[int, int]]]] = [[None] * ncols for _ in range(nrows)]
    out: List[List[Dict[str, Any]]] = [[{"html": ""} for _ in range(ncols)] for _ in range(nrows)]
    for r in range(nrows):
        for c in range(ncols):
            cell = rows[r][c] or {}
            colspan = int(cell.get("colspan") or 1)
            rowspan = int(cell.get("rowspan") or 1)
            html = cell.get("html") or ""
            if owner[r][c] is not None:
                # Inside an earlier cell's span. An empty cell that forgot its
                # "covered" mark is fine; real content or a span here is an overlap.
                if not cell.get("covered") and (html.strip() or colspan > 1 or rowspan > 1):
                    raise TableError(f"Table cells overlap at row {r + 1}, column {c + 1}.")
                out[r][c] = {"html": "", "covered": True}
                continue
            if cell.get("covered"):
                owner[r][c] = (r, c)
                continue  # nothing covers it: an ordinary empty cell
            if colspan < 1 or rowspan < 1 or r + rowspan > nrows or c + colspan > ncols:
                raise TableError(f"The cell at row {r + 1}, column {c + 1} spans outside the table.")
            for rr in range(r, r + rowspan):
                for cc in range(c, c + colspan):
                    if owner[rr][cc] is not None:
                        raise TableError(f"Table cells overlap at row {rr + 1}, column {cc + 1}.")
                    owner[rr][cc] = (r, c)
            stored: Dict[str, Any] = {"html": sanitize_html(html)}
            if colspan > 1:
                stored["colspan"] = colspan
            if rowspan > 1:
                stored["rowspan"] = rowspan
            if cell.get("header"):
                stored["header"] = True
            out[r][c] = stored
    return out


def _model_cell(raw: Any) -> Tuple[str, int, int, bool]:
    if isinstance(raw, str):
        return _clean_text(raw), 1, 1, False
    if not isinstance(raw, dict):
        return "", 1, 1, False
    return (
        _clean_text(raw.get("text")),
        _span(raw.get("colspan"), MAX_TABLE_COLS),
        _span(raw.get("rowspan"), MAX_TABLE_ROWS),
        raw.get("header") is True,
    )


def table_from_model_rows(raw_rows: Any) -> Optional[Dict[str, Any]]:
    """The model's table rows (HTML-table order: positions covered by a span are
    left out) -> TableData {"rows": full grid}.

    Spans are expanded, short rows padded, spans clipped so they never overlap
    or leave the table, and the grid is clamped to 100 x 20. Rows and columns
    in which no cell starts (made only by over-long spans or empty rows) are
    dropped, shrinking the spans across them. None when there is no cell."""
    if not isinstance(raw_rows, list):
        return None
    raw_rows = raw_rows[:MAX_TABLE_ROWS]
    nrows = len(raw_rows)
    occupied: Set[Tuple[int, int]] = set()
    # (row, col) -> (cell without spans, width, height)
    anchors: Dict[Tuple[int, int], Tuple[Dict[str, Any], int, int]] = {}
    for r, raw_row in enumerate(raw_rows):
        if not isinstance(raw_row, list):
            continue
        c = 0
        for raw_cell in raw_row:
            while (r, c) in occupied:
                c += 1
            if c >= MAX_TABLE_COLS:
                break
            text, colspan, rowspan, header = _model_cell(raw_cell)
            colspan = min(colspan, MAX_TABLE_COLS - c)
            rowspan = min(rowspan, nrows - r)
            # Clip the span where it would run into a cell spanning down from above.
            width = 1
            while width < colspan and (r, c + width) not in occupied:
                width += 1
            height = 1
            while height < rowspan and all((r + height, c + k) not in occupied for k in range(width)):
                height += 1
            for rr in range(r, r + height):
                for cc in range(c, c + width):
                    occupied.add((rr, cc))
            cell: Dict[str, Any] = {"html": text_to_html(text)}
            if header:
                cell["header"] = True
            anchors[(r, c)] = (cell, width, height)
            c += width
    if not anchors:
        return None

    rows_kept = sorted({r for r, _ in anchors})
    cols_kept = sorted({c for _, c in anchors})
    row_at = {r: i for i, r in enumerate(rows_kept)}
    col_at = {c: i for i, c in enumerate(cols_kept)}
    grid: List[List[Dict[str, Any]]] = [[{"html": ""} for _ in cols_kept] for _ in rows_kept]
    for (r, c), (cell, width, height) in anchors.items():
        span_rows = [row_at[x] for x in range(r, r + height) if x in row_at]
        span_cols = [col_at[x] for x in range(c, c + width) if x in col_at]
        for rr in span_rows:
            for cc in span_cols:
                grid[rr][cc] = {"html": "", "covered": True}
        top, left = row_at[r], col_at[c]
        anchor = {"html": cell["html"]}
        if len(span_cols) > 1:
            anchor["colspan"] = len(span_cols)
        if len(span_rows) > 1:
            anchor["rowspan"] = len(span_rows)
        if cell.get("header"):
            anchor["header"] = True
        grid[top][left] = anchor
    return {"rows": grid}


# ---------------------------------------------------------------- paper

def paper_dims_mm(paper: Optional[Dict[str, Any]]) -> Tuple[float, float]:
    """(width, height) in mm of a paper dict, orientation applied (A4 portrait if unknown)."""
    paper = paper or DEFAULT_PAPER
    w, h = PAPER_SIZES_MM.get(paper.get("size"), PAPER_SIZES_MM["A4"])
    if paper.get("orientation") == "landscape":
        w, h = h, w
    return w, h


def paper_margin_mm(paper: Optional[Dict[str, Any]]) -> float:
    m = _number((paper or {}).get("margin"))
    return DEFAULT_MARGIN_MM if m is None else min(max(m, 5.0), 40.0)


def _paper_from_points(width: float, height: float) -> Optional[Tuple[str, str]]:
    """A PDF page whose physical size (points) is a standard paper size, within 3%."""
    w_mm, h_mm = width * 25.4 / 72, height * 25.4 / 72
    short, long_ = min(w_mm, h_mm), max(w_mm, h_mm)
    for size, (pw, ph) in PAPER_SIZES_MM.items():
        if abs(short - pw) <= pw * 0.03 and abs(long_ - ph) <= ph * 0.03:
            return size, "landscape" if w_mm > h_mm else "portrait"
    return None


def _paper_from_aspect(width: float, height: float) -> Tuple[str, str]:
    """Nearest of A4 / Letter / Legal by proportions (A3, A5 and B5 have A4's shape,
    so only a physical size can tell them apart). A4 unless another is clearly closer."""
    orientation = "landscape" if width > height else "portrait"
    ratio = min(width, height) / max(width, height)
    dist = {size: abs(ratio - PAPER_SIZES_MM[size][0] / PAPER_SIZES_MM[size][1]) for size in ("A4", "Letter", "Legal")}
    best = min(dist, key=dist.get)
    if best != "A4" and dist["A4"] - dist[best] < 0.03:
        best = "A4"
    return best, orientation


def _text_extent(raw_blocks: Any) -> Optional[float]:
    """How much of the page width the text spans (0..1), from the model's boxes."""
    boxes = [convert_box(b.get("box_2d")) for b in raw_blocks or [] if isinstance(b, dict)]
    boxes = [b for b in boxes if b]
    if not boxes:
        return None
    return max(b[0] + b[2] for b in boxes) - min(b[0] for b in boxes)


def choose_paper(pages: Sequence[Dict[str, Any]], is_pdf: bool = False) -> Dict[str, Any]:
    """The new paper for the whole document.

    pages: [{"paper_size", "orientation", "width", "height", "blocks"}] per page,
    with the model's guesses and the original's size (PDF points or image pixels).
    1. A PDF whose pages have a standard physical size: that size.
    2. The model's most common valid guess.
    3. The nearest standard size by the first page's proportions.
    4. A4 portrait.
    Margin: 18 mm, or 12 mm when the original's text runs nearly edge to edge.
    """
    choice: Optional[Tuple[str, str]] = None
    if is_pdf:
        physical = [
            _paper_from_points(p["width"], p["height"])
            for p in pages
            if _number(p.get("width")) and _number(p.get("height"))
        ]
        physical = [x for x in physical if x]
        if physical:
            choice = Counter(physical).most_common(1)[0][0]
    if choice is None:
        guesses = [
            (p.get("paper_size"), p.get("orientation") if p.get("orientation") in ORIENTATIONS else "portrait")
            for p in pages
            if p.get("paper_size") in PAPER_SIZES_MM
        ]
        if guesses:
            choice = Counter(guesses).most_common(1)[0][0]
    if choice is None:
        for p in pages:
            w, h = _number(p.get("width")), _number(p.get("height"))
            if w and h and w > 0 and h > 0:
                choice = _paper_from_aspect(w, h)
                break
    size, orientation = choice or ("A4", "portrait")

    extents = sorted(e for e in (_text_extent(p.get("blocks")) for p in pages) if e is not None)
    wide = bool(extents) and extents[len(extents) // 2] > 0.86
    return {"size": size, "orientation": orientation, "margin": NARROW_MARGIN_MM if wide else DEFAULT_MARGIN_MM}


# ---------------------------------------------------------------- transcription -> blocks

MIN_LAYOUT_PX = 12  # smaller gaps and indents are noise (skewed photos, loose boxes)
MAX_SPACING_BEFORE = 80
MAX_INDENT = 200
INDENT_STEP = 8
EDGE_TOLERANCE = 0.02  # left edges this close (fraction of the width) are the same edge


def _font_px(font_size_pt: Any) -> Optional[int]:
    n = _number(font_size_pt)
    if n is None or n <= 0:
        return None
    return int(round(min(max(n * 4 / 3, 9), 48)))


def _left_baseline(xs: List[float]) -> Optional[float]:
    """The page's text edge: the leftmost left edge that another block shares
    (so a single stray block further left doesn't indent everything else)."""
    if not xs:
        return None
    xs = sorted(xs)
    if len(xs) >= 3:
        for a, b in zip(xs, xs[1:]):
            if b - a <= EDGE_TOLERANCE:
                return a
    return xs[0]


def _layout(blocks: List[Dict[str, Any]], paper: Dict[str, Any]) -> None:
    """Add spacingBefore / indent (px on the new paper) measured from the original's boxes."""
    w_mm, h_mm = paper_dims_mm(paper)
    page_px = h_mm * PX_PER_MM
    content_w_px = (w_mm - 2 * paper_margin_mm(paper)) * PX_PER_MM

    prev_bottom: Optional[float] = None
    for b in blocks:
        box = b["box"]
        if not box:
            continue
        if prev_bottom is not None:
            style = b["style"]
            line = style["fontSize"] * style["lineHeight"]
            gap = (box[1] - prev_bottom) * page_px - line
            if gap >= MIN_LAYOUT_PX:
                b["style"]["spacingBefore"] = int(round(min(gap, MAX_SPACING_BEFORE)))
        prev_bottom = box[1] + box[3]

    flowing = [b for b in blocks if b["box"] and b["type"] != "table" and b["style"].get("align") in ("left", "justify")]
    base = _left_baseline([b["box"][0] for b in flowing])
    if base is None:
        return
    for b in flowing:
        px = (b["box"][0] - base) * content_w_px
        if px < MIN_LAYOUT_PX:
            continue
        indent = min(int(round(px / INDENT_STEP)) * INDENT_STEP, MAX_INDENT)
        if indent > 0:
            b["style"]["indent"] = indent


def convert_page_blocks(
    raw_blocks: Iterable[Any], seen_ids: Set[str], paper: Optional[Dict[str, Any]] = None
) -> List[Dict[str, Any]]:
    """Raw model blocks -> WorkspaceBlock dicts.

    A raw block is {type, text, rows?, align?, font_size?, bold?, box_2d}; any
    field may be missing or wrong, and a bad block is skipped, never fatal.
    paper: the document's new paper (spacing and indents are measured on it).
    """
    blocks: List[Dict[str, Any]] = []
    for raw in raw_blocks or []:
        if not isinstance(raw, dict):
            continue
        text = _clean_text(raw.get("text"))
        btype = raw.get("type") if raw.get("type") in BLOCK_TYPES else "body"
        table = table_from_model_rows(raw.get("rows")) if btype == "table" else None
        if btype == "table" and table is None:
            btype = "body"  # a "table" without cells: keep whatever text it has
        if btype != "table" and not text:
            continue
        box = convert_box(raw.get("box_2d"))

        style: Dict[str, Any] = dict(TYPE_STYLES[btype])
        size = _font_px(raw.get("font_size"))
        if size:
            style["fontSize"] = size
        if raw.get("bold") is True:
            style["fontWeight"] = 700
        if raw.get("align") in ALIGNS:
            style["align"] = raw.get("align")  # for a table: how text sits in its cells
        elif btype != "table":
            style["align"] = _alignment(box)

        block: Dict[str, Any] = {
            "id": new_block_id(seen_ids),
            "type": btype,
            "html": "" if table else text_to_html(text),
            "box": box,
            "script": detect_script(
                " ".join(html_to_text(c["html"]) for row in table["rows"] for c in row) if table else text
            ),
            "style": style,
        }
        if table:
            block["table"] = table
        plain = " ".join(html_to_text(c["html"]) for row in table["rows"] for c in row) if table else text
        uncertain = uncertain_words(raw.get("uncertain"), plain)
        if uncertain:
            block["uncertain"] = uncertain
        blocks.append(block)
    _layout(blocks, paper or DEFAULT_PAPER)
    return blocks


# ---------------------------------------------------------------- export

class _RunParser(HTMLParser):
    """Inline html -> [(text, bold, italic)] with "\n" for <br>."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.runs: List[Tuple[str, bool, bool]] = []
        self.bold = 0
        self.italic = 0
        self.drop_depth = 0

    def handle_starttag(self, tag, attrs):
        if tag in DROP_CONTENT_TAGS:
            self.drop_depth += 1
        elif self.drop_depth:
            return
        elif tag == "br":
            self.runs.append(("\n", False, False))
        elif tag in ("b", "strong"):
            self.bold += 1
        elif tag in ("i", "em"):
            self.italic += 1

    def handle_startendtag(self, tag, attrs):
        if tag == "br" and not self.drop_depth:
            self.runs.append(("\n", False, False))

    def handle_endtag(self, tag):
        if tag in DROP_CONTENT_TAGS:
            self.drop_depth = max(0, self.drop_depth - 1)
        elif tag in ("b", "strong"):
            self.bold = max(0, self.bold - 1)
        elif tag in ("i", "em"):
            self.italic = max(0, self.italic - 1)

    def handle_data(self, data):
        if not self.drop_depth and data:
            self.runs.append((data, self.bold > 0, self.italic > 0))


_MD_SPECIAL = re.compile(r"([\\`*_\[\]<>|])")
_HTML_SPECIAL = {"&": "&amp;", "<": "&lt;", ">": "&gt;", "[": "&#91;", "]": "&#93;",
                 "*": "&#42;", "_": "&#95;", "`": "&#96;", "\\": "&#92;", "|": "&#124;"}


def _escape(text: str, flavor: str) -> str:
    if flavor == "md":
        return _MD_SPECIAL.sub(r"\\\1", text)
    if flavor == "html_md":
        # For markdown rendered to HTML (the PDF engine renders raw HTML, so user
        # text must never reach it as markup).
        return "".join(_HTML_SPECIAL.get(c, c) for c in text)
    return text


_LINE_START = re.compile(r"^(#{1,6}|[-+]|\d{1,9}[.)])(\s|$)")


def _escape_line_start(line: str, flavor: str) -> str:
    """Stop a line's own text ("1. ...", "# ...", "- ...") from becoming markdown structure."""
    m = _LINE_START.match(line)
    if not m or flavor not in ("md", "html_md"):
        return line
    marker = m.group(1)
    if flavor == "md":
        esc = marker[:-1] + "\\" + marker[-1] if marker[0].isdigit() else "\\" + marker
    else:
        last = f"&#{ord(marker[-1])};"
        esc = marker[:-1] + last if marker[0].isdigit() else f"&#{ord(marker[0])};" + marker[1:]
    return esc + line[len(marker):]


def _inline_lines(value: str, flavor: str, italic_all: bool = False) -> List[str]:
    """Block html -> markdown lines (one per <br>-separated line)."""
    p = _RunParser()
    p.feed(value or "")
    p.close()
    lines: List[List[Tuple[str, bool, bool]]] = [[]]
    for text, bold, italic in p.runs:
        parts = text.split("\n")
        for i, part in enumerate(parts):
            if i:
                lines.append([])
            if part:
                lines[-1].append((part, bold, italic or italic_all))
    italic_mark = "" if flavor == "docx" else "*"
    out: List[str] = []
    for runs in lines:
        # Merge neighbours with the same formatting so markers don't stutter.
        merged: List[List[Any]] = []
        for text, bold, italic in runs:
            if merged and merged[-1][1] == bold and merged[-1][2] == italic:
                merged[-1][0] += text
            else:
                merged.append([text, bold, italic])
        pieces = []
        for text, bold, italic in merged:
            core = text.strip()
            if not core:
                pieces.append(text)
                continue
            lead = text[: len(text) - len(text.lstrip())]
            trail = text[len(text.rstrip()):]
            mark = ("**" if bold else "") + (italic_mark if italic else "")
            pieces.append(f"{lead}{mark}{_escape(core, flavor)}{mark[::-1]}{trail}")
        out.append(_escape_line_start("".join(pieces).strip(), flavor))
    return out


def _table_markdown(block: Dict[str, Any], flavor: str) -> List[str]:
    """A table block -> GFM table lines. The first row is the header row (GFM
    needs one); covered positions are empty cells; a cell's lines are joined
    with <br> (md) or a space."""
    rows = [r for r in ((block.get("table") or {}).get("rows") or []) if isinstance(r, list) and r]
    if not rows:
        return []
    ncols = max(len(r) for r in rows)
    joiner = "<br>" if flavor == "md" else " "

    def cell_text(cell: Any) -> str:
        if not isinstance(cell, dict) or cell.get("covered"):
            return ""
        text = joiner.join(l for l in _inline_lines(cell.get("html") or "", flavor) if l)
        # md / html_md escape "|" themselves; the plain text engines split cells on it.
        return text if flavor in ("md", "html_md") else text.replace("|", "\u00a6")

    lines = []
    for i, row in enumerate(rows):
        cells = [cell_text(c) for c in row] + [""] * (ncols - len(row))
        lines.append("| " + " | ".join(cells) + " |")
        if i == 0:
            lines.append("|" + "|".join([" --- "] * ncols) + "|")
    return lines


def frame_of(block: Any) -> Optional[List[float]]:
    """A free-layout block's place on its sheet, [x, y, width, height] as fractions of the paper
    (like a shape's box), or None for a block that flows like a document's paragraph."""
    frame = block.get("frame") if isinstance(block, dict) else None
    if not (isinstance(frame, list) and len(frame) == 4):
        return None
    if not all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in frame):
        return None
    return [float(v) for v in frame] if frame[2] > 0 else None


def reading_order(blocks: Any) -> List[Dict[str, Any]]:
    """Blocks in the order they're read: flowing blocks as they are, then free-layout blocks
    top to bottom (left to right on the same line), whatever order they're layered in."""
    blocks = [b for b in blocks if isinstance(b, dict)] if isinstance(blocks, list) else []
    flowing = [b for b in blocks if frame_of(b) is None]
    framed = sorted((b for b in blocks if frame_of(b) is not None), key=lambda b: (round(frame_of(b)[1] * 50), frame_of(b)[0]))
    return flowing + framed


def content_to_markdown(content: Optional[Dict[str, Any]], flavor: str = "md") -> str:
    """Blocks in reading order -> markdown.

    title "# ", heading "## ", caption italic, list_item "- ", table a GFM
    table, body paragraphs; <b>/<strong> -> **, <i>/<em> -> *, <br> -> line
    break, other tags stripped. Shapes and the paper are not represented.

    flavor: "md" (backslash escapes), "html_md" (entity escapes, for the HTML
    PDF engine), "docx"/"plain" (no escaping; docx has no single-* italics).
    """
    hard_break = "  \n" if flavor in ("md", "html_md") else "\n"
    paragraphs: List[str] = []
    for page in (content or {}).get("pages") or []:
        for block in reading_order(page.get("blocks") if isinstance(page, dict) else None):
            btype = block.get("type")
            if btype == "table":
                table = _table_markdown(block, flavor)
                if any(l.strip("| -") for l in table):
                    paragraphs.append("\n".join(table))
                continue
            lines = [l for l in _inline_lines(block.get("html") or "", flavor, italic_all=btype == "caption") if l]
            if not lines:
                continue
            if btype == "title":
                paragraphs.append("# " + " ".join(lines))
            elif btype == "heading":
                paragraphs.append("## " + " ".join(lines))
            elif btype == "list_item":
                paragraphs.append("- " + (hard_break + "  ").join(lines))
            else:
                paragraphs.append(hard_break.join(lines))
    return "\n\n".join(paragraphs) + ("\n" if paragraphs else "")
