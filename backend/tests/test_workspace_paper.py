"""The new paper: tables, shapes, paper size, layout from the original's boxes,
and exports that reproduce the paper (services/workspace_export.py).

Uses the fixtures of test_workspace.py: Gemini is never called and exports are
written to tmp_path. Chrome is faked, except in the one test that prints a
real PDF when Chrome is installed (web fonts off, so it needs no network).
"""
import io
import json

import docx
import pytest
from docx.oxml.ns import qn
from pypdf import PdfReader, PdfWriter

from services import workspace_ai, workspace_export
from services import doc_generator as doc_module
from services.workspace_content import (
    PAPER_SIZES_MM,
    TableError,
    choose_paper,
    content_to_markdown,
    convert_page_blocks,
    count_words,
    normalize_table_grid,
    table_from_model_rows,
)
from services.workspace_files import pdf_page_size
from test_workspace import API, _folder, _ready_file, _user, client  # noqa: F401  (client is a fixture)


def _grid_shape(table):
    return [["C" if c.get("covered") else c["html"] for c in row] for row in table["rows"]]


# ---------------------------------------------------------------- tables from the model

def test_model_rows_expand_spans_into_a_full_grid():
    t = table_from_model_rows([
        [{"text": "Name", "colspan": 2, "header": True}, {"text": "Note", "rowspan": 3, "header": True}],
        [{"text": "a"}, {"text": "b"}],
        [{"text": "c"}],  # short row: padded
        [],  # trailing row nothing reaches: dropped
    ])
    assert _grid_shape(t) == [["Name", "C", "Note"], ["a", "b", "C"], ["c", "", "C"]]
    first = t["rows"][0]
    assert first[0] == {"html": "Name", "colspan": 2, "header": True}
    assert first[2] == {"html": "Note", "rowspan": 3, "header": True}
    assert all(len(r) == 3 for r in t["rows"])


def test_model_rows_are_clipped_and_defensive():
    # Text is escaped, bad spans become 1, a span running into another is clipped.
    t = table_from_model_rows([
        [{"text": "<b>x</b> & y", "colspan": "2"}, {"text": "tall", "rowspan": 2}],
        [{"text": "wide", "colspan": 5}, "plain string", 42, None],
    ])
    assert _grid_shape(t) == [
        ["&lt;b&gt;x&lt;/b&gt; &amp; y", "tall", "", "", ""],
        ["wide", "C", "plain string", "", ""],
    ]
    assert t["rows"][0][1] == {"html": "tall", "rowspan": 2}
    assert t["rows"][1][0] == {"html": "wide"}  # colspan 5 clipped by the cell spanning down into it

    big = table_from_model_rows([[{"text": str(c)} for c in range(30)] for _ in range(150)])
    assert len(big["rows"]) == 100 and len(big["rows"][0]) == 20
    huge_span = table_from_model_rows([[{"text": "x", "colspan": 999, "rowspan": 999}]])
    assert huge_span == {"rows": [[{"html": "x"}]]}

    for bad in (None, "a | b", [], [[]], {"rows": 1}):
        assert table_from_model_rows(bad) is None


# ---------------------------------------------------------------- tables from a save

def _cell(html="", **kw):
    return {"html": html, **kw}


def test_saved_grid_is_normalised():
    rows = normalize_table_grid([
        [_cell("<b>A</b><script>bad()</script>", colspan=2, header=True), _cell("", covered=True), _cell("x", covered=True)],
        [_cell('<span onclick="x()">c</span>'), _cell("d"), _cell("e", rowspan=1, colspan=1)],
    ])
    assert rows == [
        [{"html": "<b>A</b>", "colspan": 2, "header": True}, {"html": "", "covered": True}, {"html": ""}],
        [{"html": "c"}, {"html": "d"}, {"html": "e"}],
    ]
    # An empty cell inside a span that forgot "covered" is fine.
    assert normalize_table_grid([[_cell("a", rowspan=2)], [_cell("")]])[1][0] == {"html": "", "covered": True}


@pytest.mark.parametrize("rows,needle", [
    ([[_cell("a"), _cell("b")], [_cell("c")]], "same number of cells"),
    ([[_cell("a", colspan=3), _cell(covered=True)]], "outside"),
    ([[_cell("a", rowspan=2)]], "outside"),
    ([[_cell("a", rowspan=2), _cell("b")], [_cell("c", colspan=2), _cell(covered=True)]], "overlap"),
    ([[_cell("a", colspan=2), _cell("real text")]], "overlap"),
    ([[_cell("x")] * 21], "20 columns"),
    ([], "at least one row"),
])
def test_bad_saved_grids_are_rejected(rows, needle):
    with pytest.raises(TableError, match=needle):
        normalize_table_grid(rows)


# ---------------------------------------------------------------- paper

def test_paper_follows_the_models_most_common_guess():
    pages = [
        {"paper_size": "A5", "orientation": "landscape", "width": 1000, "height": 700, "blocks": []},
        {"paper_size": "A5", "orientation": "landscape", "width": 1000, "height": 700, "blocks": []},
        {"paper_size": "A4", "orientation": "portrait", "width": 1000, "height": 700, "blocks": []},
    ]
    assert choose_paper(pages) == {"size": "A5", "orientation": "landscape", "margin": 18}
    # A missing orientation means portrait; invalid sizes are ignored.
    assert choose_paper([{"paper_size": "Legal"}, {"paper_size": "A9"}])["size"] == "Legal"


@pytest.mark.parametrize("width,height,expected", [
    (1240, 1754, ("A4", "portrait")),  # A4 scan
    (1754, 1240, ("A4", "landscape")),
    (2550, 3300, ("Letter", "portrait")),  # Letter scan
    (2550, 4200, ("Legal", "portrait")),
    (3000, 4000, ("A4", "portrait")),  # a 3:4 phone photo: not clearly Letter, so A4
])
def test_paper_from_the_originals_proportions_when_the_model_gives_none(width, height, expected):
    got = choose_paper([{"paper_size": None, "orientation": None, "width": width, "height": height, "blocks": []}])
    assert (got["size"], got["orientation"]) == expected


def test_pdf_page_size_beats_the_guess_and_defaults():
    letter = [{"paper_size": "A4", "orientation": "portrait", "width": 612, "height": 792, "blocks": []}]
    assert choose_paper(letter, is_pdf=True)["size"] == "Letter"
    a3_landscape = [{"paper_size": "A4", "width": 1191, "height": 842, "blocks": []}]
    assert choose_paper(a3_landscape, is_pdf=True)[("size")] == "A3"
    assert choose_paper(a3_landscape, is_pdf=True)["orientation"] == "landscape"
    odd = [{"paper_size": "B5", "orientation": "portrait", "width": 500, "height": 900, "blocks": []}]
    assert choose_paper(odd, is_pdf=True)["size"] == "B5"  # not a standard size: the model decides
    assert choose_paper([]) == {"size": "A4", "orientation": "portrait", "margin": 18}
    # Text running nearly edge to edge on the original: a narrower margin.
    wide = [{"paper_size": "A4", "blocks": [{"box_2d": [100, 20, 200, 980]}]}]
    assert choose_paper(wide)["margin"] == 12


def test_pdf_page_size_reads_the_crop_box_and_rotation():
    w = PdfWriter()
    w.add_blank_page(width=200, height=300)
    w.add_blank_page(width=200, height=300).rotate(90)
    buf = io.BytesIO()
    w.write(buf)
    pages = PdfReader(io.BytesIO(buf.getvalue())).pages
    assert pdf_page_size(pages[0]) == (200, 300)
    assert pdf_page_size(pages[1]) == (300, 200)


# ---------------------------------------------------------------- blocks: style and layout

A4 = {"size": "A4", "orientation": "portrait", "margin": 18}


def _raw(text, box, **kw):
    return {"type": kw.pop("type", "body"), "text": text, "box_2d": box, **kw}


def test_font_size_bold_and_align_come_from_the_model():
    blocks = convert_page_blocks([
        _raw("Title", [50, 300, 90, 700], type="title", font_size=18, bold=False, align="center"),
        _raw("tiny", [100, 100, 120, 900], font_size=4, bold=True, align="justify"),
        _raw("huge", [130, 100, 150, 900], font_size=100, align="sideways"),
        _raw("no size", [160, 100, 180, 400], font_size="12", bold="yes"),
    ], set(), A4)
    title, tiny, huge, plain = (b["style"] for b in blocks)
    assert title["fontSize"] == 24 and title["fontWeight"] == 700 and title["align"] == "center"  # 18pt = 24px
    assert tiny["fontSize"] == 9 and tiny["fontWeight"] == 700 and tiny["align"] == "justify"  # clamped up
    assert huge["fontSize"] == 48 and huge["align"] == "left"  # clamped down; bad align -> the box guess
    assert plain["fontSize"] == 15 and plain["fontWeight"] == 400  # bad values -> type defaults


def test_spacing_before_comes_from_gaps_between_boxes():
    # A4 is 1123 px tall: a 0.1 gap is ~112 px, minus one 15px * 1.65 line.
    blocks = convert_page_blocks([
        _raw("one", [100, 100, 120, 900]),
        _raw("two", [125, 100, 145, 900]),  # the next line: no extra space
        _raw("three", [200, 100, 220, 900]),  # ~55 px gap
        _raw("four", [600, 100, 620, 900]),  # a big gap: capped
        _raw("five", [300, 100, 320, 900]),  # above the previous block (another column): none
    ], set(), A4)
    spacing = [b["style"].get("spacingBefore") for b in blocks]
    assert spacing[0] is None and spacing[1] is None and spacing[4] is None
    assert 25 <= spacing[2] <= 40 and spacing[3] == 80


def test_indent_is_measured_from_the_shared_left_edge():
    # Content width on A4 with 18 mm margins: (210 - 36) mm = ~658 px.
    blocks = convert_page_blocks([
        _raw("stray note far left", [50, 20, 70, 200]),
        _raw("para", [100, 100, 120, 900]),
        _raw("para", [130, 105, 150, 900]),  # 0.005 to the right: noise, no indent
        _raw("indented", [160, 160, 180, 900]),  # 0.06 * 658 = ~39 px -> 40
        _raw("centred", [190, 400, 210, 600], align="center"),
        _raw("deep", [220, 600, 240, 900], align="left"),  # capped at 200
    ], set(), A4)
    indents = [b["style"].get("indent") for b in blocks]
    assert indents == [None, None, None, 40, None, 200]


def test_table_blocks_and_odd_model_output():
    blocks = convert_page_blocks([
        {"type": "table", "text": "", "rows": [[{"text": "ក", "header": True}, {"text": "B"}]], "box_2d": [100, 100, 300, 900], "font_size": 10.5},
        {"type": "table", "text": "a | b", "rows": []},  # no cells: kept as text
        {"type": "table", "text": "", "rows": "nope"},  # nothing at all: dropped
        {"type": "nonsense", "text": "x"},
        {"text": None}, "junk", None,
    ], set(), A4)
    table, as_text, other = blocks
    assert table["type"] == "table" and table["html"] == "" and table["script"] == "mixed"
    assert table["table"] == {"rows": [[{"html": "ក", "header": True}, {"html": "B"}]]}
    assert table["style"]["fontSize"] == 14 and "align" not in table["style"]
    assert as_text["type"] == "body" and as_text["html"] == "a | b" and "table" not in as_text
    assert other["type"] == "body" and other["box"] is None


def test_transcription_builds_the_paper_and_tables(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    client.fake.pages = {1: {
        "paper_size": "A5", "orientation": "portrait",
        "blocks": [
            {"type": "heading", "text": "តារាង", "align": "center", "font_size": 16, "bold": True, "box_2d": [50, 300, 90, 700]},
            {"type": "table", "text": "", "box_2d": [120, 100, 400, 900], "font_size": 11, "bold": False, "align": "left",
             "rows": [[{"text": "ល.រ", "header": True}, {"text": "ឈ្មោះ", "header": True}], [{"text": "១"}, {"text": "សុខ ចាន់"}]]},
        ],
    }}
    got = _ready_file(client, h, folder["id"])
    content = got["content"]
    assert content["paper"] == {"size": "A5", "orientation": "portrait", "margin": 18}
    heading, table = content["pages"][0]["blocks"]
    assert heading["style"]["fontSize"] == 21 and heading["style"]["fontWeight"] == 700
    assert table["type"] == "table" and len(table["table"]["rows"]) == 2
    assert got["file"]["word_count"] == count_words(content) == 1 + 5  # the heading + the cells


# ---------------------------------------------------------------- saving

def _content_with(blocks=None, shapes=None, paper=None):
    page = {"index": 0, "width": 400, "height": 300, "blocks": blocks or []}
    if shapes is not None:
        page["shapes"] = shapes
    content = {"pages": [page]}
    if paper is not None:
        content["paper"] = paper
    return content


def _table_block(rows, **kw):
    return {"id": kw.pop("id", "t1"), "type": "table", "html": "", "box": None, "script": "khmer", "style": kw.pop("style", {}),
            "table": {"rows": rows, **kw}}


def _shape(**kw):
    return {"id": "s1", "kind": "rect", "box": [0.1, 0.1, 0.5, 0.2], "stroke": "#112233", "fill": None, "strokeWidth": 2, **kw}


def _save(client, h, fid, content, version=1):
    return client.put(f"{API}/files/{fid}/content", json={"content": content, "base_version": version}, headers=h)


def test_tables_shapes_and_paper_are_saved(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    fid = _ready_file(client, h, folder["id"])["file"]["id"]
    table = _table_block(
        [
            [_cell("<b>ឈ្មោះ</b>", colspan=2, header=True), _cell(covered=True)],
            [_cell('<img src=x onerror="alert(1)">a<script>alert(2)</script>'), _cell('<span onclick="x()" style="color: #ff0000">b</span>')],
        ],
        colWidths=[1, 2.5],
        style={"spacingBefore": 24, "indent": 16, "fontSize": 13},
    )
    table["html"] = "ignored"
    body = {"id": "b1", "type": "body", "html": "x", "box": None, "script": "latin", "style": {}, "table": {"rows": [[_cell("q")]]}}
    shapes = [
        _shape(),
        _shape(id="s2", kind="ellipse", fill="#abcdef", box=[-1, 0.5, 2, 0.1]),
        _shape(id="s3", kind="line", flip=True, strokeWidth=0),
    ]
    content = _content_with([table, body], shapes, {"size": "Legal", "orientation": "landscape", "margin": 25})
    r = _save(client, h, fid, content)
    assert r.status_code == 200, r.text
    assert r.json()["word_count"] == 3 + 1  # cells count, covered cells and shapes don't

    saved = client.get(f"{API}/files/{fid}", headers=h).json()["content"]
    assert saved["paper"] == {"size": "Legal", "orientation": "landscape", "margin": 25}
    page = saved["pages"][0]
    t, b = page["blocks"]
    assert t["html"] == "" and t["style"] == {"spacingBefore": 24, "indent": 16, "fontSize": 13}
    assert t["table"] == {
        "rows": [
            [{"html": "<b>ឈ្មោះ</b>", "colspan": 2, "header": True}, {"html": "", "covered": True}],
            [{"html": "a"}, {"html": '<span style="color: #ff0000">b</span>'}],
        ],
        "colWidths": [1, 2.5],
    }
    assert "table" not in b  # only table blocks carry a table
    assert page["shapes"][0] == _shape()
    assert page["shapes"][1]["box"] == [0.0, 0.5, 1.0, 0.1]  # clamped like block boxes
    assert page["shapes"][2]["flip"] is True and page["shapes"][2]["strokeWidth"] == 0
    blob = json.dumps(saved)
    for bad in ("<script", "onerror", "onclick", "<img", "alert"):
        assert bad not in blob

    # Old-style content (no shapes, no paper) still saves and stays that way.
    plain = _content_with([body])
    r = _save(client, h, fid, plain, version=2)
    assert r.status_code == 200, r.text
    saved = client.get(f"{API}/files/{fid}", headers=h).json()["content"]
    assert "paper" not in saved and "shapes" not in saved["pages"][0]


def test_wrong_length_col_widths_are_dropped(client):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    fid = _ready_file(client, h, folder["id"])["file"]["id"]
    r = _save(client, h, fid, _content_with([_table_block([[_cell("a"), _cell("b")]], colWidths=[1, 2, 3])]))
    assert r.status_code == 200, r.text
    saved = client.get(f"{API}/files/{fid}", headers=h).json()["content"]
    assert "colWidths" not in saved["pages"][0]["blocks"][0]["table"]


@pytest.mark.parametrize("content", [
    _content_with([{**_table_block([[_cell("a")]]), "table": None}]),  # a table block without a table
    _content_with([_table_block([[_cell("a"), _cell("b")], [_cell("c")]])]),  # ragged grid
    _content_with([_table_block([[_cell("a", colspan=2)]])]),  # span outside the grid
    _content_with([_table_block([[_cell("a", rowspan=2), _cell("b")], [_cell("c", colspan=2), _cell(covered=True)]])]),  # overlap
    _content_with([_table_block([[_cell("a")] * 21])]),  # > 20 columns
    _content_with([_table_block([[_cell("a")]] * 101)]),  # > 100 rows
    _content_with([_table_block([[_cell("a", colspan=0)]])]),
    _content_with([_table_block([[_cell("a"), _cell("b")]], colWidths=[1, -2])]),
    _content_with([_table_block([[_cell("x" * 10_001)]])]),
    _content_with(shapes=[_shape(stroke="red")]),
    _content_with(shapes=[_shape(fill='#fff" onload="alert(1)')]),
    _content_with(shapes=[_shape(kind="star")]),
    _content_with(shapes=[_shape(strokeWidth=21)]),
    _content_with(shapes=[_shape(box=[0.1, 0.2, 0.3])]),
    _content_with(shapes=[_shape(id=f"s{i}") for i in range(201)]),
    _content_with(paper={"size": "A6", "orientation": "portrait", "margin": 18}),
    _content_with(paper={"size": "A4", "orientation": "upside", "margin": 18}),
    _content_with(paper={"size": "A4", "orientation": "portrait", "margin": 41}),
    _content_with(paper={"size": "A4", "orientation": "portrait", "margin": 4}),
    _content_with([{"id": "b1", "type": "body", "html": "x", "box": None, "script": "latin", "style": {"spacingBefore": 201}}]),
    _content_with([{"id": "b1", "type": "body", "html": "x", "box": None, "script": "latin", "style": {"indent": -1}}]),
])
def test_bad_tables_shapes_and_paper_are_rejected(client, content):
    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    fid = _ready_file(client, h, folder["id"])["file"]["id"]
    r = _save(client, h, fid, content)
    assert r.status_code == 422, r.text
    assert client.get(f"{API}/files/{fid}", headers=h).json()["file"]["version"] == 1


def test_table_cells_count_toward_the_size_limit(client, monkeypatch):
    import routes.workspace as ws_routes

    _, h = _user("alice@example.com")
    folder = _folder(client, h)
    fid = _ready_file(client, h, folder["id"])["file"]["id"]
    monkeypatch.setattr(ws_routes, "MAX_TOTAL_HTML", 100)
    r = _save(client, h, fid, _content_with([_table_block([[_cell("x" * 60), _cell("y" * 60)]])]))
    assert r.status_code == 422 and "too large" in r.text


# ---------------------------------------------------------------- markdown

TABLE_CONTENT = {"pages": [{"blocks": [
    {"type": "body", "html": "Before"},
    {"type": "table", "html": "", "table": {"rows": [
        [{"html": "<b>Name</b>", "colspan": 2, "header": True}, {"html": "", "covered": True}, {"html": "Note"}],
        [{"html": "a|b"}, {"html": "line<br>two"}, {"html": "", "covered": True}],
    ]}},
    {"type": "table", "html": "", "table": {"rows": [[{"html": ""}]]}},  # empty: left out
], "shapes": [{"id": "s", "kind": "rect"}]}]}


def test_markdown_tables():
    md = content_to_markdown(TABLE_CONTENT, "md")
    assert md == (
        "Before\n\n"
        "| **Name** |  | Note |\n"
        "| --- | --- | --- |\n"
        "| a\\|b | line<br>two |  |\n"
    )
    assert "a&#124;b" in content_to_markdown(TABLE_CONTENT, "html_md")
    plain = content_to_markdown(TABLE_CONTENT, "plain")
    assert "| a¦b | line two |  |" in plain  # the plain PDF engine splits cells on "|"
    assert count_words(TABLE_CONTENT) == 1 + 1 + 1 + 1 + 2


# ---------------------------------------------------------------- export: Word

KHMER_PAGE = {
    "paper": {"size": "A5", "orientation": "landscape", "margin": 10},
    "pages": [
        {"index": 0, "width": 800, "height": 600, "blocks": [
            {"id": "h", "type": "heading", "html": "ព្រះរាជាណាចក្រកម្ពុជា", "box": None, "script": "khmer",
             "style": {"align": "center", "fontFamily": '"Moul", "Kantumruy Pro", sans-serif', "fontSize": 20, "fontWeight": 700}},
            {"id": "p", "type": "body", "html": 'ជាតិ <b>សាសនា</b> <span style="color: #c00000; background-color: #ffff00">ព្រះមហាក្សត្រ</span>',
             "box": None, "script": "khmer", "style": {"indent": 40, "spacingBefore": 24, "align": "justify"}},
            {"id": "l", "type": "list_item", "html": "ចំណុច", "box": None, "script": "khmer", "style": {}},
        ], "shapes": [{"id": "s1", "kind": "ellipse", "box": [0.1, 0.1, 0.2, 0.2], "stroke": "#ff0000", "fill": "#00ff00", "strokeWidth": 2}]},
        {"index": 1, "width": 800, "height": 600, "blocks": [
            {"id": "t", "type": "table", "html": "", "box": None, "script": "khmer", "style": {"fontSize": 12},
             "table": {"rows": [
                 [{"html": "ល.រ", "header": True}, {"html": "ឈ្មោះ", "colspan": 2, "header": True}, {"html": "", "covered": True}],
                 [{"html": "១"}, {"html": "សុខ"}, {"html": "ចាន់", "rowspan": 2}],
                 [{"html": "២"}, {"html": "&lt;img src=x onerror=alert(1)&gt;"}, {"html": "", "covered": True}],
             ], "colWidths": [1, 2, 2]}},
        ]},
    ],
}


def _saved_file(client, h, content):
    folder = _folder(client, h)
    fid = _ready_file(client, h, folder["id"], filename="ឯកសារ <b>.png")["file"]["id"]
    r = _save(client, h, fid, content)
    assert r.status_code == 200, r.text
    return fid


def _export(client, h, fid, fmt):
    r = client.post(f"{API}/files/{fid}/export", json={"format": fmt}, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert set(body) == {"download_url", "filename"} and body["filename"].endswith(f".{fmt}")
    # Downloads are private: the exported file needs the same login as the export.
    assert client.get(body["download_url"]).status_code == 401
    dl = client.get(body["download_url"], headers=h)
    assert dl.status_code == 200
    return dl.content


def test_docx_export_reproduces_the_paper(client):
    _, h = _user("alice@example.com")
    fid = _saved_file(client, h, KHMER_PAGE)
    d = docx.Document(io.BytesIO(_export(client, h, fid, "docx")))

    section = d.sections[0]
    assert round(section.page_width.mm) == 210 and round(section.page_height.mm) == 148  # A5 landscape
    assert round(section.left_margin.mm) == 10 and round(section.top_margin.mm) == 10

    heading, para, item = d.paragraphs[:3]
    assert heading.text == "ព្រះរាជាណាចក្រកម្ពុជា" and heading.alignment == 1  # centre
    run = heading.runs[0]
    fonts = run._r.rPr.rFonts
    assert fonts.get(qn("w:ascii")) == "Moul" and fonts.get(qn("w:cs")) == "Moul"
    assert run.bold and run._r.rPr.find(qn("w:bCs")) is not None
    assert run.font.size.pt == 15 and run._r.rPr.find(qn("w:szCs")).get(qn("w:val")) == "30"  # 20px = 15pt

    assert para.text == "ជាតិ សាសនា ព្រះមហាក្សត្រ"
    assert para.paragraph_format.left_indent.pt == 30 and para.paragraph_format.space_before.pt == 18
    bold_run = [r for r in para.runs if r.text == "សាសនា"][0]
    red_run = [r for r in para.runs if r.text == "ព្រះមហាក្សត្រ"][0]
    assert bold_run.bold and str(red_run.font.color.rgb) == "C00000"
    assert red_run._r.rPr.find(qn("w:shd")).get(qn("w:fill")) == "FFFF00"
    assert para.runs[0]._r.rPr.rFonts.get(qn("w:cs")) == "Kantumruy Pro"  # the default font
    assert item.style.name == "List Bullet"

    (table,) = d.tables
    assert (len(table.rows), len(table.columns)) == (3, 3)
    assert table.style.name == "Table Grid"
    top = table.rows[0]._tr.tc_lst
    assert len(top) == 2 and top[1].grid_span == 2  # "ឈ្មោះ" spans two columns
    assert table.cell(0, 1).text == "ឈ្មោះ" and table.cell(0, 2).text == "ឈ្មោះ"
    assert table.cell(1, 2).text == table.cell(2, 2).text == "ចាន់"  # merged down
    assert table.cell(1, 2)._tc.vMerge == "restart"
    assert table.cell(2, 1).text == "<img src=x onerror=alert(1)>"  # text, not markup
    widths = [c.width for c in table.columns]
    assert widths[1] == widths[2] and abs(widths[1] - 2 * widths[0]) < 1000
    assert any(p.paragraph_format.page_break_before for p in d.paragraphs[3:])  # page 2 starts a new page


# ---------------------------------------------------------------- export: PDF

def test_pdf_page_escapes_everything_and_draws_the_paper():
    attack = '<img src=x onerror=alert(1)>'
    content = json.loads(json.dumps(KHMER_PAGE))
    content["pages"][1]["blocks"][0]["table"]["rows"][2][1]["html"] = f"{attack}&lt;script&gt;x&lt;/script&gt;"
    content["pages"][0]["blocks"][1]["style"]["fontFamily"] = 'x"; } body { background: url(file:///etc/passwd) } .a {'
    content["pages"][0]["blocks"][1]["style"]["color"] = "red; background: url(x)"
    content["pages"][0]["shapes"].append({"id": "s2", "kind": "rect", "box": [0, 0, 1, 1], "stroke": '#fff" onload="alert(1)', "fill": "url(#x)", "strokeWidth": 1})
    html = workspace_export.build_pdf_html(content, 'Title <script>alert("t")</script>')

    assert "<title>Title &lt;script&gt;alert(&quot;t&quot;)&lt;/script&gt;</title>" in html
    assert "<script" not in html and "<img" not in html and "onerror" not in html
    assert "&lt;script&gt;x&lt;/script&gt;" in html  # the cell's escaped text stays text
    for bad in ("onload", "url(x)", "url(#x)", "url(file:///etc", "/etc/passwd", "red;"):
        assert bad not in html
    assert "Content-Security-Policy" in html and "default-src 'none'" in html
    assert "size: 210mm 148mm" in html and "padding: 10mm" in html  # A5 landscape, 10 mm margin
    assert html.count('<section class="sheet">') == 2
    assert 'colspan="2"' in html and 'rowspan="2"' in html and html.count("<td") == 7  # 9 positions, 2 covered
    assert "<ellipse" in html and 'fill="#00ff00"' in html
    assert 'stroke="#262624"' in html and 'fill="none"' in html  # the bad shape colours fell back
    assert "ព្រះរាជាណាចក្រកម្ពុជា" in html
    assert "&quot;Moul&quot;" in html  # a font from the block's style, quoted safely


def test_pdf_export_prints_the_paper_with_chrome(client, monkeypatch):
    _, h = _user("alice@example.com")
    fid = _saved_file(client, h, KHMER_PAGE)
    printed = {}

    def fake_chrome(cmd, **_):
        printed["html"] = open(cmd[-1], encoding="utf-8").read()
        out = [a for a in cmd if a.startswith("--print-to-pdf=")][0].split("=", 1)[1]
        w = PdfWriter()
        w.add_blank_page(width=595, height=420)
        w.add_metadata({"/Title": "x" * 600})  # big enough to count as a real PDF
        with open(out, "wb") as f:
            w.write(f)

    monkeypatch.setattr(doc_module, "CHROME_BIN", "/usr/bin/chrome")
    monkeypatch.setattr(doc_module.subprocess, "run", fake_chrome)
    pdf = _export(client, h, fid, "pdf")
    assert pdf.startswith(b"%PDF")
    assert "size: 210mm 148mm" in printed["html"] and "ព្រះរាជាណាចក្រកម្ពុជា" in printed["html"]
    assert "Sastra AI Document" not in printed["html"]  # not the chat document template

    # Chrome failing falls back to the plain document PDF.
    def broken_chrome(cmd, **_):
        raise OSError("no chrome")

    monkeypatch.setattr(doc_module.subprocess, "run", broken_chrome)
    assert _export(client, h, fid, "pdf").startswith(b"%PDF")
    assert not [p for p in client.gen_dir.glob("*.pdf") if p.stat().st_size == 0]


def test_markdown_export_has_tables(client):
    _, h = _user("alice@example.com")
    fid = _saved_file(client, h, KHMER_PAGE)
    md = _export(client, h, fid, "md").decode("utf-8")
    assert "| ល.រ | ឈ្មោះ |  |" in md and "| --- | --- | --- |" in md
    assert "\\<img src=x onerror=alert(1)\\>" in md


@pytest.mark.skipif(not doc_module.CHROME_BIN, reason="Chrome is not installed")
def test_real_chrome_prints_one_sheet_per_page_at_the_paper_size(tmp_path, monkeypatch):
    monkeypatch.setattr(workspace_export, "WEB_FONTS", False)  # no network in tests
    out = tmp_path / "paper.pdf"
    workspace_export.build_pdf(KHMER_PAGE, "Paper", out)
    pages = PdfReader(str(out)).pages
    assert len(pages) == 2
    w_mm, h_mm = (float(v) * 25.4 / 72 for v in (pages[0].mediabox.width, pages[0].mediabox.height))
    assert abs(w_mm - 210) < 1 and abs(h_mm - 148) < 1


def test_paper_sizes_match_the_contract():
    from typing import get_args
    from routes.workspace import PaperSize

    assert set(get_args(PaperSize)) == set(PAPER_SIZES_MM) == {"A3", "A4", "A5", "B5", "Letter", "Legal"}
    assert set(workspace_ai.PAGE_SCHEMA.properties["paper_size"].enum) == set(PAPER_SIZES_MM)
    block = workspace_ai.PAGE_SCHEMA.properties["blocks"].items
    assert "table" in block.properties["type"].enum
    assert set(block.property_ordering) == set(block.properties) and set(block.required) <= set(block.properties)


def test_block_schema_requires_table_rows():
    # With "rows" optional, gemini-3.5-flash-lite returned table blocks with no rows at all.
    from services import workspace_ai

    assert "rows" in workspace_ai.BLOCK_SCHEMA.required


def test_table_keeps_the_models_cell_alignment():
    from services.workspace_content import convert_page_blocks

    blocks = convert_page_blocks([
        {"type": "table", "text": "", "align": "center", "font_size": 11, "bold": False, "box_2d": [500, 50, 700, 950],
         "rows": [[{"text": "ឆ្នាំ", "header": True}], [{"text": "២០២៣"}]]},
    ], set())
    assert blocks[0]["type"] == "table"
    assert blocks[0]["style"]["align"] == "center"


def test_paper_style_persists_and_exports_across_formats(client, tmp_path):
    import zipfile
    from services.workspace_export import build_docx, build_pdf_html
    from services.workspace_styles import DOC_STYLE_IDS, get_doc_style

    assert len(DOC_STYLE_IDS) == 9
    assert get_doc_style("ministry-kbach")["frame"] == "kbach-emerald"

    _, h = _user("alice@example.com")
    styled_content = {
        "paper": {"size": "A4", "orientation": "portrait", "margin": 20, "style": "ministry-kbach"},
        "pages": [{
            "index": 0,
            "width": 794,
            "height": 1123,
            "blocks": [
                {"id": "b1", "type": "heading", "html": "លិខិតផ្លូវការ", "script": "khmer", "style": {}},
                {
                    "id": "b2",
                    "type": "table",
                    "html": "",
                    "script": "khmer",
                    "style": {},
                    "table": {
                        "borders": True,
                        "headerRow": True,
                        "rows": [[{"html": "ល.រ", "header": True}, {"html": "បរិយាយ", "header": True}], [{"html": "១"}, {"html": "ទិន្នន័យ"}]],
                    },
                },
            ],
        }],
    }
    fid = _saved_file(client, h, styled_content)
    saved = client.get(f"{API}/files/{fid}", headers=h).json()["content"]
    assert saved["paper"]["style"] == "ministry-kbach"

    # Unknown style id is rejected by PaperIn validation
    bad_r = _save(client, h, fid, {**styled_content, "paper": {**styled_content["paper"], "style": "bogus-style"}}, version=2)
    assert bad_r.status_code == 422

    html = build_pdf_html(saved, "អាជ្ញាប័ណ្ណ")
    assert "paper-frame" in html
    assert "#14532D" in html
    assert "#FDFCF8" in html

    docx_path = tmp_path / "styled.docx"
    build_docx(saved, "អាជ្ញាប័ណ្ណ", docx_path)
    with zipfile.ZipFile(docx_path) as zf:
        document_xml = zf.read("word/document.xml").decode("utf-8")
    assert "w:pgBorders" in document_xml
    assert "14532D" in document_xml

    # Dark Kraing manuscript style exports dark surface + gold border + light ink
    kraing_content = {
        "paper": {"size": "A4", "orientation": "landscape", "margin": 20, "style": "kraing-black"},
        "pages": [{"id": "p1", "blocks": [{"id": "b1", "type": "body", "html": "សាស្ត្រាក្រាំងខ្មៅ"}]}],
    }
    kraing_html = build_pdf_html(kraing_content, "ក្រាំងខ្មៅ")
    assert "#1E221D" in kraing_html
    assert "#F2ECE1" in kraing_html
    assert "paper-frame" in kraing_html
