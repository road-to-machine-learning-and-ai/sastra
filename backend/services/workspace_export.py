"""Workspace export: the editor's new paper as Word, PDF or Markdown.

Word and PDF reproduce the paper (size, orientation, margins), each original
page starting a new sheet, and every block's look: alignment, indent, spacing,
font, size, weight, colours, line height, tables with merged cells and (PDF
only) shapes. Markdown is the text with GFM tables.

Stored content was validated on save, but older files lack the newer fields
and transcriptions never went through the save validator, so everything is
read defensively here: unknown or invalid values fall back to the defaults,
html is sanitised again and colours / fonts are re-checked before they reach
a document.

Files are stored through doc_generator.save_generated, so they live with the
other generated documents and download from /api/documents/generated/<id>.
"""
import html as html_lib
import logging
import math
import re
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from services.workspace_content import (
    ALIGNS,
    DEFAULT_MARGIN_MM,
    DROP_CONTENT_TAGS,
    MAX_TABLE_COLS,
    MAX_TABLE_ROWS,
    ORIENTATIONS,
    PAPER_SIZES_MM,
    PX_PER_MM,
    SAFE_COLOR,
    TYPE_STYLES,
    content_to_markdown,
    paper_dims_mm,
    paper_margin_mm,
    sanitize_html,
)

logger = logging.getLogger("cambo.services.workspace_export")

FORMATS = ("docx", "pdf", "md")
PT_PER_PX = 0.75

DEFAULT_FONT = "Kantumruy Pro"
# The editor's default stack (frontend --font-khmer), then Khmer fonts a
# machine may have, then the font bundled in data/fonts (see _font_face_css).
CSS_FALLBACK_FAMILIES = ['"Kantumruy Pro"', '"Noto Sans Khmer"', '"Khmer OS"', '"Khmer OS System"', '"Sastra Khmer"', '"Inter"', "sans-serif"]
GENERIC_FAMILIES = {
    "serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "emoji", "math", "fangsong",
    "ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded", "inherit", "initial", "unset", "revert",
}
# The same families the editor loads (frontend/index.html), so the PDF matches the
# screen. Without network access Chrome falls back to the bundled / system fonts.
WEB_FONTS = True
GOOGLE_FONTS_CSS = (
    "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700"
    "&family=Kantumruy+Pro:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600"
    "&family=Noto+Sans+Khmer:wght@300;400;500;600;700&family=Battambang:wght@400;700&family=Siemreap"
    "&family=Moul&family=Hanuman:wght@400;700&family=Noto+Serif+Khmer:wght@400;700"
    "&family=Suwannaphum:wght@400;700&family=Kdam+Thmor+Pro&family=Bayon&family=Preahvihear&display=block"
)

# Mirrors the editor (frontend editor/blocks.ts and PagePane.tsx).
TEXT_COLOR = "#262624"
TABLE_BORDER = "#262624"
HEADER_SHADE = "#EFEBE2"
LIST_INDENT_PX = 18


# ---------------------------------------------------------------- reading content

def _number(v: Any) -> Optional[float]:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    v = float(v)
    return v if math.isfinite(v) else None


def _clamp(v: float, lo: float, hi: float) -> float:
    return min(max(v, lo), hi)


def safe_color(value: Any) -> Optional[str]:
    """A colour that passed the save whitelist (#hex or rgb()/rgba()), else None."""
    if isinstance(value, str) and len(value) <= 64 and SAFE_COLOR.match(value.strip()):
        return value.strip()
    return None


def color_hex(value: Any) -> Optional[str]:
    """A safe colour as "RRGGBB" for Word, or None (invalid or fully transparent)."""
    value = safe_color(value)
    if not value:
        return None
    if value.startswith("#"):
        h = value[1:]
        if len(h) in (3, 4):
            if len(h) == 4 and h[3] == "0":
                return None
            return "".join(c * 2 for c in h[:3]).upper()
        if len(h) in (6, 8):
            if len(h) == 8 and h[6:] == "00":
                return None
            return h[:6].upper()
        return None
    nums = re.findall(r"[\d.]+%?", value)
    if len(nums) < 3:
        return None
    if len(nums) >= 4:
        a = nums[3]
        try:
            alpha = float(a[:-1]) / 100 if a.endswith("%") else float(a)
        except ValueError:
            alpha = 1.0
        if alpha <= 0:
            return None
    out = []
    for n in nums[:3]:
        try:
            v = float(n[:-1]) * 2.55 if n.endswith("%") else float(n)
        except ValueError:
            return None
        out.append(int(_clamp(round(v), 0, 255)))
    return "".join(f"{v:02X}" for v in out)


def font_families(value: Any) -> List[str]:
    """A CSS font-family list -> plain family names (quotes removed, generic names dropped)."""
    if not isinstance(value, str):
        return []
    names = []
    for part in value.split(","):
        name = re.sub(r"[^\w\s.-]", "", part, flags=re.UNICODE)
        name = re.sub(r"\s+", " ", name).strip()
        if name and name.lower() not in GENERIC_FAMILIES and len(name) <= 80:
            names.append(name)
    return names


def read_paper(content: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """content.paper with every field checked; A4 portrait 18 mm when missing."""
    raw = (content or {}).get("paper")
    raw = raw if isinstance(raw, dict) else {}
    return {
        "size": raw.get("size") if raw.get("size") in PAPER_SIZES_MM else "A4",
        "orientation": raw.get("orientation") if raw.get("orientation") in ORIENTATIONS else "portrait",
        "margin": paper_margin_mm(raw) if raw else DEFAULT_MARGIN_MM,
    }


def block_style(block: Dict[str, Any]) -> Dict[str, Any]:
    """The block's effective style: its type's defaults, overridden by its own valid values."""
    btype = block.get("type") if block.get("type") in TYPE_STYLES else "body"
    raw = block.get("style") if isinstance(block.get("style"), dict) else {}
    s: Dict[str, Any] = {
        **TYPE_STYLES[btype],
        "align": None,
        "underline": False,
        "color": None,
        "highlight": None,
        "letterSpacing": 0.0,
        "spacingAfter": 10.0 if btype == "title" else 8.0,
        "spacingBefore": 0.0,
        "indent": 0.0,
        "families": [],
    }
    for key, lo, hi in (
        ("fontSize", 1, 400), ("fontWeight", 1, 1000), ("lineHeight", 0.1, 10), ("letterSpacing", -100, 1000),
        ("spacingAfter", 0, 2000), ("spacingBefore", 0, 200), ("indent", 0, 400),
    ):
        v = _number(raw.get(key))
        if v is not None:
            s[key] = _clamp(v, lo, hi)
    for key in ("italic", "underline"):
        if isinstance(raw.get(key), bool):
            s[key] = raw[key]
    if raw.get("align") in ALIGNS:
        s["align"] = raw["align"]
    s["color"] = safe_color(raw.get("color"))
    s["highlight"] = safe_color(raw.get("highlight"))
    s["families"] = font_families(raw.get("fontFamily"))
    s["bold"] = s["fontWeight"] >= 600
    return s


@dataclass
class Cell:
    html: str
    colspan: int = 1
    rowspan: int = 1
    header: bool = False


@dataclass
class Table:
    nrows: int
    ncols: int
    cells: Dict[Tuple[int, int], Cell] = field(default_factory=dict)  # drawn cells by top-left position
    widths: List[float] = field(default_factory=list)  # column fractions, summing to 1

    def all_header(self, r: int) -> bool:
        row = [cell for (rr, _), cell in self.cells.items() if rr == r]
        return bool(row) and all(cell.header for cell in row)


def _span(v: Any, limit: int) -> int:
    n = _number(v)
    return int(_clamp(round(n), 1, limit)) if n is not None else 1


def read_table(block: Dict[str, Any]) -> Optional[Table]:
    """A table block's grid, tolerating anything: ragged rows are padded, spans
    clipped to the grid and to each other, size capped at 100 x 20."""
    data = block.get("table")
    rows = data.get("rows") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        return None
    rows = [r if isinstance(r, list) else [] for r in rows[:MAX_TABLE_ROWS]]
    nrows = len(rows)
    ncols = min(max((len(r) for r in rows), default=0), MAX_TABLE_COLS)
    if not nrows or not ncols:
        return None
    t = Table(nrows, ncols)
    taken = set()
    for r in range(nrows):
        for c in range(ncols):
            if (r, c) in taken:
                continue
            raw = rows[r][c] if c < len(rows[r]) and isinstance(rows[r][c], dict) else {}
            html = raw.get("html") if isinstance(raw.get("html"), str) and not raw.get("covered") else ""
            cs, rs = _span(raw.get("colspan"), ncols - c), _span(raw.get("rowspan"), nrows - r)
            width = 1
            while width < cs and (r, c + width) not in taken:
                width += 1
            height = 1
            while height < rs and all((r + height, c + k) not in taken for k in range(width)):
                height += 1
            for rr in range(r, r + height):
                for cc in range(c, c + width):
                    taken.add((rr, cc))
            t.cells[(r, c)] = Cell(sanitize_html(html), width, height, raw.get("header") is True)
    widths = data.get("colWidths")
    nums = [_number(w) for w in widths] if isinstance(widths, list) and len(widths) == ncols else []
    if nums and all(w is not None and w > 0 for w in nums):
        total = sum(nums)
        t.widths = [w / total for w in nums]
    else:
        t.widths = [1 / ncols] * ncols
    return t


def _pages(content: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    pages = (content or {}).get("pages")
    return [p for p in pages if isinstance(p, dict)] if isinstance(pages, list) else []


def _blocks(page: Dict[str, Any]) -> List[Dict[str, Any]]:
    blocks = page.get("blocks")
    return [b for b in blocks if isinstance(b, dict)] if isinstance(blocks, list) else []


# ---------------------------------------------------------------- inline html -> runs

@dataclass
class Run:
    text: str  # "\n" is a line break
    bold: bool = False
    italic: bool = False
    underline: bool = False
    color: Optional[str] = None
    background: Optional[str] = None


class _RunParser(HTMLParser):
    """Sanitised inline html (b strong i em u br span) -> runs with their formatting."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.runs: List[Run] = []
        self.stack: List[Tuple[str, Dict[str, Any]]] = []
        self.fmt: Dict[str, Any] = {}
        self.drop = 0

    def handle_starttag(self, tag, attrs):
        if tag in DROP_CONTENT_TAGS:
            self.drop += 1
            return
        if self.drop:
            return
        if tag == "br":
            self.runs.append(Run("\n"))
            return
        new = dict(self.fmt)
        if tag in ("b", "strong"):
            new["bold"] = True
        elif tag in ("i", "em"):
            new["italic"] = True
        elif tag == "u":
            new["underline"] = True
        elif tag == "span":
            for decl in (dict(attrs).get("style") or "").split(";"):
                prop, _, value = decl.partition(":")
                prop = prop.strip().lower()
                if prop == "color" and safe_color(value):
                    new["color"] = value.strip()
                elif prop == "background-color" and safe_color(value):
                    new["background"] = value.strip()
        else:
            return
        self.stack.append((tag, self.fmt))
        self.fmt = new

    def handle_startendtag(self, tag, attrs):
        if tag == "br" and not self.drop:
            self.runs.append(Run("\n"))

    def handle_endtag(self, tag):
        if tag in DROP_CONTENT_TAGS:
            self.drop = max(0, self.drop - 1)
            return
        if not any(t == tag for t, _ in self.stack):
            return
        while self.stack:
            t, previous = self.stack.pop()
            self.fmt = previous
            if t == tag:
                break

    def handle_data(self, data):
        if data and not self.drop:
            self.runs.append(Run(data, **self.fmt))


def inline_runs(html: str) -> List[Run]:
    p = _RunParser()
    p.feed(html or "")
    p.close()
    return p.runs


# ---------------------------------------------------------------- Word

def _docx_font(style: Dict[str, Any]) -> str:
    return style["families"][0] if style["families"] else DEFAULT_FONT


def _pt(px: float) -> float:
    return round(px * PT_PER_PX * 2) / 2  # Word stores half points


# Child order of w:rPr and w:pPr in the WordprocessingML schema (Word rejects other orders).
_RPR_SEQ = (
    "w:rStyle", "w:rFonts", "w:b", "w:bCs", "w:i", "w:iCs", "w:caps", "w:smallCaps", "w:strike", "w:dstrike",
    "w:outline", "w:shadow", "w:emboss", "w:imprint", "w:noProof", "w:snapToGrid", "w:vanish", "w:webHidden",
    "w:color", "w:spacing", "w:w", "w:kern", "w:position", "w:sz", "w:szCs", "w:highlight", "w:u", "w:effect",
    "w:bdr", "w:shd", "w:fitText", "w:vertAlign", "w:rtl", "w:cs", "w:em", "w:lang", "w:eastAsianLayout",
    "w:specVanish", "w:oMath",
)
_PPR_SEQ = (
    "w:pStyle", "w:keepNext", "w:keepLines", "w:pageBreakBefore", "w:framePr", "w:widowControl", "w:numPr",
    "w:suppressLineNumbers", "w:pBdr", "w:shd", "w:tabs", "w:suppressAutoHyphens", "w:kinsoku", "w:wordWrap",
    "w:overflowPunct", "w:topLinePunct", "w:autoSpaceDE", "w:autoSpaceDN", "w:bidi", "w:adjustRightInd",
    "w:snapToGrid", "w:spacing", "w:ind", "w:contextualSpacing", "w:mirrorIndents", "w:suppressOverlap", "w:jc",
    "w:textDirection", "w:textAlignment", "w:textboxTightWrap", "w:outlineLvl", "w:divId", "w:cnfStyle", "w:rPr",
    "w:sectPr", "w:pPrChange",
)


def _insert_ordered(parent, el, tag: str, sequence) -> None:
    """Insert `el` into a w:rPr / w:pPr in schema order."""
    old = parent.find(el.tag)
    if old is not None:
        parent.remove(old)
    successors = sequence[sequence.index(tag) + 1:] if tag in sequence else ()
    parent.insert_element_before(el, *successors)


def _shading(fill: str):
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    return shd


def _format_run(run, *, font: str, size_pt: float, bold: bool, italic: bool, underline: bool,
                color: Optional[str], shade: Optional[str]) -> None:
    """Apply formatting so Khmer renders too: Word uses the complex-script
    properties (w:cs font, w:szCs, w:bCs, w:iCs) for Khmer text."""
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Pt, RGBColor

    rPr = run._r.get_or_add_rPr()
    fonts = rPr.get_or_add_rFonts()
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(attr), font)
    if bold:
        run.bold = True
        rPr.get_or_add_bCs()
    if italic:
        run.italic = True
        rPr.get_or_add_iCs()
    if underline:
        run.underline = True
    if color:
        run.font.color.rgb = RGBColor.from_string(color)
    run.font.size = Pt(size_pt)
    sz_cs = OxmlElement("w:szCs")
    sz_cs.set(qn("w:val"), str(int(round(size_pt * 2))))
    _insert_ordered(rPr, sz_cs, "w:szCs", _RPR_SEQ)
    if shade:
        _insert_ordered(rPr, _shading(shade), "w:shd", _RPR_SEQ)
    lang = OxmlElement("w:lang")
    lang.set(qn("w:bidi"), "km-KH")
    _insert_ordered(rPr, lang, "w:lang", _RPR_SEQ)


def _add_runs(paragraph, html: str, style: Dict[str, Any], *, bold: bool = False) -> None:
    font = _docx_font(style)
    size_pt = _pt(style["fontSize"])
    block_color = color_hex(style["color"])
    for r in inline_runs(html):
        run = paragraph.add_run()
        if r.text == "\n":
            run.add_break()
        else:
            run.text = r.text
        _format_run(
            run,
            font=font,
            size_pt=size_pt,
            bold=bold or style["bold"] or r.bold,
            italic=style["italic"] or r.italic,
            underline=style["underline"] or r.underline,
            color=color_hex(r.color) or block_color,
            shade=color_hex(r.background),
        )


def _line_spacing(paragraph_format, style: Dict[str, Any]) -> None:
    """CSS line-height is a multiple of the font size; Word's "multiple" is of the
    font's own (much taller, for Khmer) line, so use an "at least" height."""
    from docx.enum.text import WD_LINE_SPACING
    from docx.shared import Pt

    paragraph_format.line_spacing = Pt(max(1.0, _pt(style["fontSize"] * style["lineHeight"])))
    paragraph_format.line_spacing_rule = WD_LINE_SPACING.AT_LEAST


def _spacer(doc, height_px: float, page_break: bool = False):
    """An empty paragraph exactly `height_px` tall (space around tables; keeps tables apart)."""
    from docx.enum.text import WD_LINE_SPACING
    from docx.shared import Pt

    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(0)
    pf.space_after = Pt(0)
    pf.line_spacing = Pt(max(1.0, _pt(height_px)))
    pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    pf.page_break_before = page_break
    run = p.add_run()
    run.font.size = Pt(1)
    return p


_WORD_ALIGN = {"left": "LEFT", "center": "CENTER", "right": "RIGHT", "justify": "JUSTIFY"}


def _docx_paragraph(doc, block: Dict[str, Any], style: Dict[str, Any]):
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Pt

    is_list = block.get("type") == "list_item"
    p = doc.add_paragraph(style="List Bullet" if is_list else None)
    pf = p.paragraph_format
    if style["align"]:
        pf.alignment = getattr(WD_ALIGN_PARAGRAPH, _WORD_ALIGN[style["align"]])
    if is_list:
        if style["indent"]:
            pf.left_indent = Pt(_pt(style["indent"] + LIST_INDENT_PX))
    elif style["indent"]:
        pf.left_indent = Pt(_pt(style["indent"]))
    pf.space_before = Pt(_pt(style["spacingBefore"]))
    pf.space_after = Pt(_pt(style["spacingAfter"]))
    _line_spacing(pf, style)
    fill = color_hex(style["highlight"])
    if fill:
        _insert_ordered(p._p.get_or_add_pPr(), _shading(fill), "w:shd", _PPR_SEQ)
    _add_runs(p, sanitize_html(block.get("html") or ""), style)
    return p


# w:tcPr children after w:shd, in schema order.
_TCPR_AFTER_SHD = ("w:noWrap", "w:tcMar", "w:textDirection", "w:tcFitText", "w:vAlign", "w:hideMark",
                   "w:headers", "w:cellIns", "w:cellDel", "w:cellMerge", "w:tcPrChange")


# w:tblPr children after w:tblInd, in schema order.
_TBLPR_AFTER_IND = ("w:tblBorders", "w:shd", "w:tblLayout", "w:tblCellMar", "w:tblLook", "w:tblCaption",
                    "w:tblDescription", "w:tblPrChange")


def _docx_table(doc, table: Table, style: Dict[str, Any], content_width_mm: float) -> None:
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Mm, Pt

    t = doc.add_table(rows=table.nrows, cols=table.ncols)
    try:
        t.style = "Table Grid"
    except Exception:  # pragma: no cover - the default template has it
        pass
    t.autofit = False
    indent_mm = style["indent"] / PX_PER_MM
    widths = [Mm(max(1.0, (content_width_mm - indent_mm) * f)) for f in table.widths]
    for ci, w in enumerate(widths):
        t.columns[ci].width = w
    # Cell objects before merging: a merge keeps the top-left w:tc, so these stay valid.
    grid = [list(row.cells) for row in t.rows]
    for r, row in enumerate(grid):
        for c, cell in enumerate(row):
            cell.width = widths[c]
    if indent_mm > 0:
        ind = OxmlElement("w:tblInd")
        ind.set(qn("w:w"), str(int(round(indent_mm / 25.4 * 1440))))  # twips
        ind.set(qn("w:type"), "dxa")
        t._tbl.tblPr.insert_element_before(ind, *_TBLPR_AFTER_IND)

    for (r, c), cell in table.cells.items():
        if cell.colspan > 1 or cell.rowspan > 1:
            try:
                grid[r][c].merge(grid[r + cell.rowspan - 1][c + cell.colspan - 1])
            except Exception as e:  # never lose the export over one odd span
                logger.warning("Could not merge table cells at %s: %s", (r, c), e)

    from docx.enum.table import WD_ALIGN_VERTICAL

    align = getattr(WD_ALIGN_PARAGRAPH, _WORD_ALIGN[style["align"]]) if style["align"] else None
    for (r, c), cell in table.cells.items():
        tc = grid[r][c]
        tc.vertical_alignment = WD_ALIGN_VERTICAL.CENTER  # cells centre their text vertically, as in the editor
        p = tc.paragraphs[0]
        pf = p.paragraph_format
        pf.space_before = Pt(0)
        pf.space_after = Pt(0)
        if align is not None:
            pf.alignment = align
        _line_spacing(pf, style)
        _add_runs(p, cell.html, style, bold=cell.header)
        if cell.header:
            tc._tc.get_or_add_tcPr().insert_element_before(_shading(HEADER_SHADE.lstrip("#")), *_TCPR_AFTER_SHD)

    if table.all_header(0):  # repeat the header row on every page the table runs onto
        trPr = t.rows[0]._tr.get_or_add_trPr()
        trPr.append(OxmlElement("w:tblHeader"))


def build_docx(content: Optional[Dict[str, Any]], title: str, path: Path) -> None:
    import docx
    from docx.enum.section import WD_ORIENT
    from docx.oxml.ns import qn
    from docx.shared import Mm

    paper = read_paper(content)
    w_mm, h_mm = paper_dims_mm(paper)
    margin = paper["margin"]

    doc = docx.Document()
    doc.core_properties.title = title
    doc.core_properties.author = "Sastra AI"
    section = doc.sections[0]
    section.orientation = WD_ORIENT.LANDSCAPE if paper["orientation"] == "landscape" else WD_ORIENT.PORTRAIT
    section.page_width, section.page_height = Mm(w_mm), Mm(h_mm)
    section.left_margin = section.right_margin = section.top_margin = section.bottom_margin = Mm(margin)
    section.header_distance = section.footer_distance = Mm(min(margin / 2, 12.7))

    normal = doc.styles["Normal"]
    normal.font.name = DEFAULT_FONT
    fonts = normal.element.get_or_add_rPr().get_or_add_rFonts()
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(attr), DEFAULT_FONT)

    content_width_mm = w_mm - 2 * margin
    for i, page in enumerate(_pages(content)):
        page_break = i > 0
        blocks = _blocks(page)
        if not blocks:
            doc.add_paragraph().paragraph_format.page_break_before = page_break
            continue
        for block in blocks:
            style = block_style(block)
            if block.get("type") == "table":
                table = read_table(block)
                if table is None:
                    continue
                if page_break or style["spacingBefore"] > 0:
                    _spacer(doc, style["spacingBefore"] or 1, page_break)
                _docx_table(doc, table, style, content_width_mm)
                _spacer(doc, style["spacingAfter"] or 1)
            else:
                p = _docx_paragraph(doc, block, style)
                p.paragraph_format.page_break_before = page_break
            page_break = False
    doc.save(str(path))


# ---------------------------------------------------------------- PDF (HTML printed by Chrome)

def _f(n: float) -> str:
    """A CSS / SVG number: finite, at most 3 decimals."""
    n = float(n) if _number(n) is not None else 0.0
    return f"{round(n, 3):g}"


def _css_families(style: Dict[str, Any]) -> str:
    names = [f'"{n}"' for n in style["families"]]
    return ", ".join(names + [f for f in CSS_FALLBACK_FAMILIES if f not in names])


def _text_css(style: Dict[str, Any]) -> List[str]:
    css = [
        f"font-family: {_css_families(style)}",
        f"font-size: {_f(style['fontSize'])}px",
        f"font-weight: {int(style['fontWeight'])}",
        f"line-height: {_f(style['lineHeight'])}",
        f"color: {style['color'] or TEXT_COLOR}",
    ]
    if style["italic"]:
        css.append("font-style: italic")
    if style["underline"]:
        css.append("text-decoration: underline")
    if style["highlight"]:
        css.append(f"background-color: {style['highlight']}")
    if style["letterSpacing"]:
        css.append(f"letter-spacing: {_f(style['letterSpacing'] / 100)}em")
    return css


def _box_css(style: Dict[str, Any], extra_left: float = 0) -> List[str]:
    css = [f"margin: {_f(style['spacingBefore'])}px 0 {_f(style['spacingAfter'])}px 0"]
    left = style["indent"] + extra_left
    if left:
        css.append(f"margin-left: {_f(left)}px")
    return css


def _attr(css: List[str]) -> str:
    return html_lib.escape("; ".join(css), quote=True)


def _html_table(table: Table, style: Dict[str, Any]) -> str:
    cols = "".join(f'<col style="width: {_f(w * 100)}%">' for w in table.widths)
    cell_css = [f"border: 1px solid {TABLE_BORDER}", "padding: 3px 5px", "vertical-align: middle"]
    if style["align"]:
        cell_css.append(f"text-align: {style['align']}")
    rows = []
    for r in range(table.nrows):
        tds = []
        for c in range(table.ncols):
            cell = table.cells.get((r, c))
            if cell is None:
                continue
            spans = (f' colspan="{cell.colspan}"' if cell.colspan > 1 else "") + (f' rowspan="{cell.rowspan}"' if cell.rowspan > 1 else "")
            css = cell_css + ([f"background-color: {HEADER_SHADE}", "font-weight: 700"] if cell.header else [])
            tds.append(f'<td{spans} style="{_attr(css)}">{cell.html or "<br>"}</td>')
        rows.append(f"<tr>{''.join(tds)}</tr>")
    table_css = _text_css(style) + ["width: 100%", "border-collapse: collapse", "table-layout: fixed"]
    return (
        f'<div class="blk-table" style="{_attr(_box_css(style))}">'
        f'<table style="{_attr(table_css)}"><colgroup>{cols}</colgroup><tbody>{"".join(rows)}</tbody></table></div>'
    )


def _html_block(block: Dict[str, Any]) -> str:
    style = block_style(block)
    if block.get("type") == "table":
        table = read_table(block)
        return _html_table(table, style) if table else ""
    is_list = block.get("type") == "list_item"
    css = _text_css(style) + _box_css(style, LIST_INDENT_PX if is_list else 0)
    if style["align"]:
        css.append(f"text-align: {style['align']}")
    html = sanitize_html(block.get("html") or "")
    cls = "blk li" if is_list else "blk"
    return f'<div class="{cls}" style="{_attr(css)}">{html or "<br>"}</div>'


def _html_shapes(shapes: Any, w_px: float, h_px: float, layer_h_px: float) -> str:
    """Shapes as one SVG over the sheet, in paper px (box fractions of the full paper).
    The layer is `layer_h_px` tall (a little less than the page, so it never spills
    onto a new page); shapes below it still draw (overflow: visible)."""
    if not isinstance(shapes, list):
        return ""
    out = []
    for s in shapes[:200]:
        if not isinstance(s, dict) or s.get("kind") not in ("rect", "ellipse", "line"):
            continue
        box = s.get("box")
        if not isinstance(box, list) or len(box) != 4 or any(_number(v) is None for v in box):
            continue
        x, y, w, h = (_clamp(float(v), 0.0, 1.0) for v in box)
        x, y, w, h = x * w_px, y * h_px, w * w_px, h * h_px
        stroke = safe_color(s.get("stroke")) or TEXT_COLOR
        fill = safe_color(s.get("fill")) or "none"
        width = _clamp(_number(s.get("strokeWidth")) or 0.0, 0.0, 20.0)
        paint = f'stroke="{html_lib.escape(stroke if width > 0 else "none")}" stroke-width="{_f(width)}"'
        if s["kind"] == "line":
            y1, y2 = (y + h, y) if s.get("flip") is True else (y, y + h)
            out.append(f'<line x1="{_f(x)}" y1="{_f(y1)}" x2="{_f(x + w)}" y2="{_f(y2)}" {paint} stroke-linecap="round"/>')
        elif s["kind"] == "ellipse":
            out.append(
                f'<ellipse cx="{_f(x + w / 2)}" cy="{_f(y + h / 2)}" rx="{_f(w / 2)}" ry="{_f(h / 2)}" '
                f'fill="{html_lib.escape(fill)}" {paint}/>'
            )
        else:
            out.append(f'<rect x="{_f(x)}" y="{_f(y)}" width="{_f(w)}" height="{_f(h)}" fill="{html_lib.escape(fill)}" {paint}/>')
    if not out:
        return ""
    return (
        f'<svg class="shapes" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {_f(w_px)} {_f(layer_h_px)}" '
        f'width="{_f(w_px)}" height="{_f(layer_h_px)}" aria-hidden="true">{"".join(out)}</svg>'
    )


def _font_face_css() -> str:
    """The Khmer font bundled with the server, so Khmer prints even offline."""
    from services import doc_generator

    path = doc_generator.KHMER_FONT_PATH
    if not path.is_file():
        return ""
    return f'@font-face {{ font-family: "Sastra Khmer"; src: url("{path.resolve().as_uri()}"); }}'


def build_pdf_html(content: Optional[Dict[str, Any]], title: str) -> str:
    """A standalone page with one fixed-size sheet per content page, ready for Chrome.

    Every piece of user text is sanitised html (escaped text plus b/i/u/br and
    colour spans) or escaped; styles come from block_style's checked values; the
    page allows no scripts (CSP) and loads only fonts."""
    paper = read_paper(content)
    w_mm, h_mm = paper_dims_mm(paper)
    margin = paper["margin"]
    sheet_h_mm = h_mm - 1  # a hair under the page, so rounding never adds a blank page
    w_px, h_px, sheet_h_px = w_mm * PX_PER_MM, h_mm * PX_PER_MM, sheet_h_mm * PX_PER_MM

    sheets = []
    for page in _pages(content):
        body = "".join(_html_block(b) for b in _blocks(page))
        sheets.append(f'<section class="sheet">{body}{_html_shapes(page.get("shapes"), w_px, h_px, sheet_h_px)}</section>')
    if not sheets:
        sheets.append('<section class="sheet"></section>')

    web_fonts = f'<link rel="stylesheet" href="{html_lib.escape(GOOGLE_FONTS_CSS, quote=True)}">' if WEB_FONTS else ""
    csp = (  # a constant: no quotes or markup to escape
        "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src file: https://fonts.gstatic.com"
    )
    return f"""<!DOCTYPE html>
<html lang="km">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{csp}">
<title>{html_lib.escape(title or "")}</title>
{web_fonts}
<style>
  {_font_face_css()}
  @page {{ size: {_f(w_mm)}mm {_f(h_mm)}mm; margin: 0; }}
  * {{ box-sizing: border-box; }}
  html, body {{ margin: 0; padding: 0; background: #ffffff; }}
  body {{
    font-family: {", ".join(CSS_FALLBACK_FAMILIES)};
    color: {TEXT_COLOR};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
    text-rendering: optimizeLegibility;
  }}
  .sheet {{
    position: relative;
    width: {_f(w_mm)}mm;
    min-height: {_f(sheet_h_mm)}mm;
    padding: {_f(margin)}mm;
    break-after: page;
    page-break-after: always;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }}
  .sheet:last-child {{ break-after: auto; page-break-after: auto; }}
  .blk {{ white-space: pre-wrap; overflow-wrap: break-word; }}
  .li {{ display: list-item; list-style: disc outside; }}
  td {{ white-space: pre-wrap; overflow-wrap: break-word; }}
  .shapes {{ position: absolute; left: 0; top: 0; width: {_f(w_mm)}mm; height: {_f(sheet_h_mm)}mm; overflow: visible; }}
</style>
</head>
<body>
{"".join(sheets)}
</body>
</html>
"""


def build_pdf(content: Optional[Dict[str, Any]], title: str, path: Path) -> None:
    from services import doc_generator

    doc_generator.doc_generator.print_html_to_pdf(build_pdf_html(content, title), path, timeout=60)
    if not path.is_file() or path.stat().st_size < 500:
        raise RuntimeError("Chrome produced no PDF")


# ---------------------------------------------------------------- entry point

def has_text(content: Optional[Dict[str, Any]]) -> bool:
    return bool(content_to_markdown(content, "md").strip())


def export_content(content: Optional[Dict[str, Any]], title: str, fmt: str) -> Dict[str, Any]:
    """Write the export and register it; returns doc_generator's metadata
    (download_url, filename, ...). Runs in a worker thread."""
    from services import doc_generator as doc_module
    from services.doc_generator import doc_generator

    if fmt not in FORMATS:
        raise ValueError(f"Unknown export format: {fmt}")
    if fmt == "md":
        return doc_generator.generate_markdown(title, content_to_markdown(content, "md"))
    if fmt == "docx":
        return doc_generator.save_generated(title, "docx", lambda p: build_docx(content, title, p))
    if doc_module.CHROME_BIN:
        try:
            return doc_generator.save_generated(title, "pdf", lambda p: build_pdf(content, title, p))
        except Exception as e:
            logger.error("Workspace PDF via Chrome failed, falling back to the plain PDF: %s", e)
    # No Chrome (or it failed): the plain document PDF, from markdown.
    flavor = "html_md" if doc_module.CHROME_BIN else "plain"
    return doc_generator.generate_pdf(title, content_to_markdown(content, flavor), "Sastra AI Assistant", "Transcription")
