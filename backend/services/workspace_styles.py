"""Khmer document visual styles and vector SVG frame rendering for PDF/Word exports.

Mirrors frontend/src/features/workspace/styles/docStyles.ts and PaperFrame.tsx so
the editor, template preview, and exported PDF match each other.
"""
import html as html_lib
from typing import Any, Dict, Optional

DOC_STYLE_IDS = (
    "official-state",
    "ministry-kbach",
    "royal-gold",
    "ceremonial-crimson",
    "modern-corporate",
    "academic-editorial",
    "palm-heritage",
    "stone-stele",
    "kraing-black",
)

DEFAULT_STYLE_SPEC: Dict[str, Any] = {
    "id": "official-state",
    "frame": "none",
    "paper_bg": "#FAF8F2",
    "ink_color": "#262624",
    "accent_color": "#1E3A8A",
    "secondary_accent": "#9A6B12",
    "border_color": "#262624",
    "table_header_bg": "#EFEBE2",
    "heading_font": "Moul",
    "body_font": "Battambang",
    "is_dark_paper": False,
}

DOC_STYLES: Dict[str, Dict[str, Any]] = {
    "official-state": dict(DEFAULT_STYLE_SPEC),
    "ministry-kbach": {
        "id": "ministry-kbach",
        "frame": "kbach-emerald",
        "paper_bg": "#FDFCF8",
        "ink_color": "#1E241E",
        "accent_color": "#1E3A8A",
        "secondary_accent": "#14532D",
        "border_color": "#14532D",
        "table_header_bg": "#E6EFE9",
        "heading_font": "Moul",
        "body_font": "Battambang",
        "is_dark_paper": False,
    },
    "royal-gold": {
        "id": "royal-gold",
        "frame": "kbach-gold",
        "paper_bg": "#FFFDF6",
        "ink_color": "#231F18",
        "accent_color": "#9A6B12",
        "secondary_accent": "#78350F",
        "border_color": "#8A6218",
        "table_header_bg": "#F6EED9",
        "heading_font": "Moul",
        "body_font": "Siemreap",
        "is_dark_paper": False,
    },
    "ceremonial-crimson": {
        "id": "ceremonial-crimson",
        "frame": "kbach-crimson",
        "paper_bg": "#FDF9F3",
        "ink_color": "#2B1818",
        "accent_color": "#8B1E1E",
        "secondary_accent": "#B4861C",
        "border_color": "#8B1E1E",
        "table_header_bg": "#F5E5E4",
        "heading_font": "Moul",
        "body_font": "Siemreap",
        "is_dark_paper": False,
    },
    "modern-corporate": {
        "id": "modern-corporate",
        "frame": "modern-bar",
        "paper_bg": "#FFFFFF",
        "ink_color": "#111827",
        "accent_color": "#B45309",
        "secondary_accent": "#1E293B",
        "border_color": "#CBD5E1",
        "table_header_bg": "#F1F5F9",
        "heading_font": "Kantumruy Pro",
        "body_font": "Kantumruy Pro",
        "is_dark_paper": False,
    },
    "academic-editorial": {
        "id": "academic-editorial",
        "frame": "editorial-rule",
        "paper_bg": "#FCFBF7",
        "ink_color": "#1C1917",
        "accent_color": "#78350F",
        "secondary_accent": "#57534E",
        "border_color": "#78350F",
        "table_header_bg": "#F3EFE6",
        "heading_font": "Noto Serif Khmer",
        "body_font": "Hanuman",
        "is_dark_paper": False,
    },
    "palm-heritage": {
        "id": "palm-heritage",
        "frame": "palm-leaf",
        "paper_bg": "#F5ECD7",
        "ink_color": "#2A2118",
        "accent_color": "#6B4423",
        "secondary_accent": "#8B6B3D",
        "border_color": "#8B6B3D",
        "table_header_bg": "#E9DCC2",
        "heading_font": "Moul",
        "body_font": "Noto Serif Khmer",
        "is_dark_paper": False,
    },
    "stone-stele": {
        "id": "stone-stele",
        "frame": "stone-stele",
        "paper_bg": "#EFEAE0",
        "ink_color": "#23201C",
        "accent_color": "#5C4033",
        "secondary_accent": "#6B6257",
        "border_color": "#6B6257",
        "table_header_bg": "#E2DACE",
        "heading_font": "Bayon",
        "body_font": "Noto Serif Khmer",
        "is_dark_paper": False,
    },
    "kraing-black": {
        "id": "kraing-black",
        "frame": "kraing-border",
        "paper_bg": "#1E221D",
        "ink_color": "#F2ECE1",
        "accent_color": "#E5C058",
        "secondary_accent": "#D4AF37",
        "border_color": "#C59B27",
        "table_header_bg": "#2B3029",
        "heading_font": "Preahvihear",
        "body_font": "Noto Serif Khmer",
        "is_dark_paper": True,
    },
}


def get_doc_style(style_id: Optional[str]) -> Optional[Dict[str, Any]]:
    """Return the style spec when a known style_id is explicitly set, else None."""
    if not style_id or style_id not in DOC_STYLES:
        return None
    return DOC_STYLES[style_id]


def _kbach_corner(x: float, y: float, rotate: int, primary: str, secondary: str) -> str:
    return (
        f'<g transform="translate({x:g}, {y:g}) rotate({rotate})">'
        f'<path d="M 4 4 L 68 4 C 52 4 46 14 34 14 C 24 14 20 8 14 14 C 8 20 14 24 14 34 C 14 46 4 52 4 68 Z" '
        f'fill="none" stroke="{primary}" stroke-width="1.8" stroke-linejoin="round"/>'
        f'<path d="M 10 10 C 26 10 34 18 46 18 C 36 22 28 28 24 40 C 18 30 12 24 10 10 Z" '
        f'fill="{secondary}" fill-opacity="0.18" stroke="{primary}" stroke-width="1.1"/>'
        f'<path d="M 18 6 C 28 6 32 2 40 6 C 46 9 52 7 58 10 M 6 18 C 6 28 2 32 6 40 C 9 46 7 52 10 58" '
        f'fill="none" stroke="{primary}" stroke-width="1.2" stroke-linecap="round"/>'
        f'<circle cx="14" cy="14" r="2.3" fill="{secondary}"/>'
        f'<circle cx="26" cy="9" r="1.3" fill="{primary}"/>'
        f'<circle cx="9" cy="26" r="1.3" fill="{primary}"/>'
        f"</g>"
    )


def build_frame_svg(style_id: Optional[str], w: float, h: float) -> str:
    """Inline SVG paper frame for PDF export (safe under default-src 'none' CSP)."""
    spec = get_doc_style(style_id)
    if not spec or spec["frame"] == "none":
        return ""
    frame = spec["frame"]
    primary = html_lib.escape(spec["border_color"], quote=True)
    secondary = html_lib.escape(spec["secondary_accent"], quote=True)
    paper_bg = html_lib.escape(spec["paper_bg"], quote=True)
    parts = []

    if frame in ("kbach-emerald", "kbach-gold", "kbach-crimson"):
        pad, inner = 26.0, 36.0
        petals = "".join(
            f'<path transform="rotate({i * 45})" d="M 0 -28 C 12 -46 14 -60 0 -70 C -14 -60 -12 -46 0 -28 Z" fill="{primary}" fill-opacity="0.4"/>'
            for i in range(8)
        )
        parts.append(
            f'<g transform="translate({w / 2:g}, {h * 0.46:g})" opacity="0.055">'
            f'<circle cx="0" cy="0" r="86" fill="none" stroke="{primary}" stroke-width="2.5"/>'
            f'<circle cx="0" cy="0" r="72" fill="none" stroke="{primary}" stroke-width="1.2" stroke-dasharray="4 4"/>'
            f'<circle cx="0" cy="0" r="26" fill="none" stroke="{primary}" stroke-width="1.5"/>{petals}</g>'
        )
        parts.append(f'<rect x="{pad:g}" y="{pad:g}" width="{w - pad * 2:g}" height="{h - pad * 2:g}" rx="3" fill="none" stroke="{primary}" stroke-width="2.2"/>')
        parts.append(f'<rect x="{inner:g}" y="{inner:g}" width="{w - inner * 2:g}" height="{h - inner * 2:g}" rx="2" fill="none" stroke="{secondary}" stroke-width="1"/>')
        parts.append(_kbach_corner(pad - 2, pad - 2, 0, primary, secondary))
        parts.append(_kbach_corner(w - pad + 2, pad - 2, 90, primary, secondary))
        parts.append(_kbach_corner(w - pad + 2, h - pad + 2, 180, primary, secondary))
        parts.append(_kbach_corner(pad - 2, h - pad + 2, 270, primary, secondary))
        parts.append(
            f'<g transform="translate({w / 2:g}, {pad - 4:g})">'
            f'<path d="M -110 12 C -70 12 -45 -2 0 -10 C 45 -2 70 12 110 12 C 70 18 42 22 0 26 C -42 22 -70 18 -110 12 Z" fill="{primary}" fill-opacity="0.07" stroke="{primary}" stroke-width="1.1"/>'
            f'<path d="M -68 12 C -40 4 -20 0 0 -6 C 20 0 40 4 68 12" fill="none" stroke="{secondary}" stroke-width="1.2"/>'
            f'<path d="M 0 -12 L 6 2 L 16 10 L 6 14 L 0 24 L -6 14 L -16 10 L -6 2 Z" fill="{secondary}" fill-opacity="0.22" stroke="{primary}" stroke-width="1.1"/>'
            f'<circle cx="0" cy="9" r="3" fill="{primary}"/></g>'
        )
        parts.append(
            f'<g transform="translate({w / 2:g}, {h - pad:g})">'
            f'<path d="M -22 0 L 0 -10 L 22 0 L 0 10 Z" fill="{paper_bg}" stroke="{primary}" stroke-width="1.3"/>'
            f'<circle cx="0" cy="0" r="3.2" fill="{secondary}"/></g>'
        )
    elif frame == "modern-bar":
        parts.append(f'<rect x="0" y="0" width="{w:g}" height="8" fill="{primary}"/>')
        parts.append(f'<rect x="0" y="8" width="{w:g}" height="2.5" fill="{secondary}" fill-opacity="0.85"/>')
        parts.append(f'<line x1="38" y1="{h - 28:g}" x2="{w - 38:g}" y2="{h - 28:g}" stroke="{primary}" stroke-opacity="0.35" stroke-width="1"/>')
    elif frame == "editorial-rule":
        parts.append(f'<line x1="42" y1="32" x2="{w - 42:g}" y2="32" stroke="{primary}" stroke-opacity="0.45" stroke-width="1.5"/>')
        parts.append(f'<line x1="42" y1="36" x2="{w - 42:g}" y2="36" stroke="{primary}" stroke-opacity="0.22" stroke-width="0.8"/>')
        parts.append(f'<line x1="42" y1="{h - 32:g}" x2="{w - 42:g}" y2="{h - 32:g}" stroke="{primary}" stroke-opacity="0.45" stroke-width="1.2"/>')
    elif frame == "palm-leaf":
        pad = 26.0
        parts.append(f'<rect x="{pad:g}" y="{pad:g}" width="{w - pad * 2:g}" height="{h - pad * 2:g}" rx="10" fill="none" stroke="{primary}" stroke-width="2"/>')
        parts.append(f'<rect x="{pad + 6:g}" y="{pad + 6:g}" width="{w - (pad + 6) * 2:g}" height="{h - (pad + 6) * 2:g}" rx="7" fill="none" stroke="{secondary}" stroke-opacity="0.65" stroke-width="0.9"/>')
        for cx in (w * 0.28, w * 0.72):
            parts.append(
                f'<g transform="translate({cx:g}, 38)"><circle cx="0" cy="0" r="7.5" fill="#FAF3E3" stroke="{primary}" stroke-width="1.4"/>'
                f'<circle cx="0" cy="0" r="3.5" fill="none" stroke="{secondary}" stroke-width="1"/></g>'
            )
        for f in (0.18, 0.34, 0.5, 0.66, 0.82):
            parts.append(f'<line x1="{pad + 16:g}" y1="{h * f:g}" x2="{w - pad - 16:g}" y2="{h * f:g}" stroke="{secondary}" stroke-opacity="0.12" stroke-width="0.8"/>')
    elif frame == "stone-stele":
        pad = 26.0
        parts.append(f'<rect x="{pad:g}" y="{pad:g}" width="{w - pad * 2:g}" height="{h - pad * 2:g}" fill="none" stroke="{primary}" stroke-width="2.5"/>')
        parts.append(f'<rect x="{pad + 8:g}" y="{pad + 8:g}" width="{w - (pad + 8) * 2:g}" height="{h - (pad + 8) * 2:g}" fill="none" stroke="{secondary}" stroke-width="1"/>')
        for rx, ry in ((pad, pad), (w - pad - 24, pad), (pad, h - pad - 24), (w - pad - 24, h - pad - 24)):
            parts.append(f'<rect x="{rx:g}" y="{ry:g}" width="24" height="24" fill="none" stroke="{primary}" stroke-width="1.4"/>')
        parts.append(f'<path d="M {w / 2 - 52:g} {pad + 8:g} L {w / 2:g} {pad - 12:g} L {w / 2 + 52:g} {pad + 8:g}" fill="none" stroke="{primary}" stroke-width="1.8"/>')
    elif frame == "kraing-border":
        pad = 26.0
        parts.append(f'<rect x="{pad:g}" y="{pad:g}" width="{w - pad * 2:g}" height="{h - pad * 2:g}" rx="2" fill="none" stroke="{primary}" stroke-width="1.8" stroke-opacity="0.85"/>')
        parts.append(f'<rect x="{pad + 7:g}" y="{pad + 7:g}" width="{w - (pad + 7) * 2:g}" height="{h - (pad + 7) * 2:g}" rx="1" fill="none" stroke="{secondary}" stroke-width="0.8" stroke-opacity="0.55"/>')
        for f in (0.333, 0.666):
            parts.append(f'<line x1="{pad + 12:g}" y1="{h * f:g}" x2="{w - pad - 12:g}" y2="{h * f:g}" stroke="{primary}" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="6 5"/>')

    if not parts:
        return ""
    return (
        f'<svg class="paper-frame" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" '
        f'width="{w:g}" height="{h:g}" preserveAspectRatio="none" aria-hidden="true">{"".join(parts)}</svg>'
    )
