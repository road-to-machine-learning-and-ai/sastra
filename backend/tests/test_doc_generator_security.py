"""The Chrome PDF engine must never render markup from the document text or title."""
from services import doc_generator as dg


def test_chrome_pdf_page_contains_no_user_markup(monkeypatch, tmp_path):
    seen = {}

    def fake_run(cmd, **_):
        seen["html"] = open(cmd[-1], encoding="utf-8").read()  # the page Chrome would print

    monkeypatch.setattr(dg.subprocess, "run", fake_run)
    attack = '<script>fetch("file:///proc/self/environ").then(r=>r.text()).then(t=>document.body.innerText=t)</script>'
    dg.doc_generator._generate_pdf_chrome(
        tmp_path / "out.pdf",
        title=f"Report {attack}",
        content=f"# Heading\n\nSome **bold** text.\n\n{attack}\n\n<img src=x onerror=alert(1)>",
        author=f"me {attack}",
        subtitle=f"sub {attack}",
    )
    html = seen["html"]
    assert "fetch(&quot;file:///proc/self/environ&quot;)" in html or "&lt;script&gt;" in html  # shown as text
    assert 'fetch("file:///proc/self/environ")' not in html
    assert "<img src=x" not in html
    assert "<strong>bold</strong>" in html  # normal markdown still renders
