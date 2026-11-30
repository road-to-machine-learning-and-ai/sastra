"""Writes Sastra AI's built-in document elements (original SVG artwork) and their manifest.

Run from backend/: python3 assets/generate_elements.py assets/elements
Recolourable elements paint with currentColor; the root's
`color` attribute is their default colour.
"""
import json
import math
import sys
from pathlib import Path

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)

GOLD = "#B8860B"
CRIMSON = "#9F1D20"
INK = "#1F2937"
SLATE = "#94A3B8"
ICON = "#374151"

MANIFEST = []


def svg(name, w, h, body, *, color=GOLD, category, km, en, recolor=True, stretch=False, width=0.25, tags="", extra=""):
    par = ' preserveAspectRatio="none"' if stretch else ""
    text = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" color="{color}"{par}{extra}>'
        f"{body}</svg>\n"
    )
    (OUT / f"{name}.svg").write_text(text, encoding="utf-8")
    MANIFEST.append({"name": name, "category": category, "km": km, "en": en, "recolor": recolor,
                     "stretch": stretch, "width": width, "tags": tags})


def fmt(n):
    return f"{n:.2f}".rstrip("0").rstrip(".")


# ───────────────────────── shared motifs ─────────────────────────

def flame(x, y, s=1.0, rot=0.0):
    """A Kbach flame leaf (ភ្ញី): a pointed leaf whose tip curls over."""
    d = ("M0,0 C-7,-6 -9,-18 -3,-30 C-1,-35 3,-38 7,-40 C4,-34 4,-28 7,-24 "
         "C10,-20 9,-12 5,-7 C3,-4 2,-2 0,0 Z")
    return f'<path transform="translate({fmt(x)},{fmt(y)}) rotate({fmt(rot)}) scale({fmt(s)})" d="{d}" fill="currentColor"/>'


def scroll(x, y, s=1.0, rot=0.0, flip=False):
    """A spiral tendril that ends in a curl."""
    sx = -s if flip else s
    d = "M0,0 C10,-2 22,-10 24,-20 C26,-30 16,-36 10,-30 C6,-26 9,-20 14,-22"
    return (f'<path transform="translate({fmt(x)},{fmt(y)}) rotate({fmt(rot)}) scale({fmt(sx)},{fmt(s)})" d="{d}" '
            f'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>')


def lotus_flower(cx, cy, r, open_petals=True):
    """A lotus seen from the front: a centre petal, two pairs beside it, a base."""
    p = []
    def petal(angle, length, width):
        a = math.radians(angle)
        tip = (cx + math.sin(a) * length, cy - math.cos(a) * length)
        # control points either side of the petal's axis
        n = (math.cos(a) * width, math.sin(a) * width)
        c1 = (cx + math.sin(a) * length * 0.45 - n[0], cy - math.cos(a) * length * 0.45 - n[1])
        c2 = (cx + math.sin(a) * length * 0.45 + n[0], cy - math.cos(a) * length * 0.45 + n[1])
        return (f'M{fmt(cx)},{fmt(cy)} Q{fmt(c1[0])},{fmt(c1[1])} {fmt(tip[0])},{fmt(tip[1])} '
                f'Q{fmt(c2[0])},{fmt(c2[1])} {fmt(cx)},{fmt(cy)} Z')
    angles = [(-62, 0.72, 0.34), (62, 0.72, 0.34), (-34, 0.9, 0.36), (34, 0.9, 0.36), (0, 1.05, 0.38)] if open_petals else [(-20, 0.9, 0.3), (20, 0.9, 0.3), (0, 1.05, 0.34)]
    for ang, L, W in angles:
        p.append(f'<path d="{petal(ang, r * L, r * W)}" fill="currentColor" fill-opacity="{0.55 if abs(ang) > 40 else 0.8 if ang else 0.7}" stroke="currentColor" stroke-width="1.2"/>')
    p.append(f'<path d="M{fmt(cx - r * 0.75)},{fmt(cy + 2)} Q{fmt(cx)},{fmt(cy + r * 0.42)} {fmt(cx + r * 0.75)},{fmt(cy + 2)} Z" fill="currentColor"/>')
    return "".join(p)


# ───────────────────────── placeholders ─────────────────────────

PH = 'fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="7 5"'
PIC = ('<path d="M{x0},{y1} L{xa},{ya} L{xb},{yb} L{xc},{yc} L{x1},{y1} Z" fill="currentColor" fill-opacity="0.45"/>'
       '<circle cx="{sx}" cy="{sy}" r="{sr}" fill="currentColor" fill-opacity="0.45"/>')


def picture_glyph(cx, cy, w):
    h = w * 0.62
    x0, x1, y1 = cx - w / 2, cx + w / 2, cy + h / 2
    return PIC.format(x0=fmt(x0), y1=fmt(y1), xa=fmt(cx - w * 0.18), ya=fmt(cy - h * 0.15), xb=fmt(cx + w * 0.05), yb=fmt(cy + h * 0.2),
                      xc=fmt(cx + w * 0.25), yc=fmt(cy - h * 0.05), x1=fmt(x1), sx=fmt(cx + w * 0.28), sy=fmt(cy - h * 0.38), sr=fmt(w * 0.09))


LABEL = 'font-family="Arial, Helvetica, sans-serif" font-weight="700" fill="currentColor" text-anchor="middle"'

svg("logo-placeholder-round", 100, 100,
    f'<circle cx="50" cy="50" r="46" {PH}/>{picture_glyph(50, 44, 34)}<text x="50" y="76" font-size="11" letter-spacing="1.5" {LABEL}>LOGO</text>',
    color=SLATE, category="placeholder", km="កន្លែងដាក់ស្លាកសញ្ញា (មូល)", en="Logo placeholder (round)", width=0.13, tags="logo emblem ស្លាកសញ្ញា")
svg("logo-placeholder-square", 100, 100,
    f'<rect x="4" y="4" width="92" height="92" rx="14" {PH}/>{picture_glyph(50, 44, 36)}<text x="50" y="78" font-size="11" letter-spacing="1.5" {LABEL}>LOGO</text>',
    color=SLATE, category="placeholder", km="កន្លែងដាក់ស្លាកសញ្ញា (ការ៉េ)", en="Logo placeholder (square)", width=0.13, tags="logo ស្លាកសញ្ញា")
svg("logo-placeholder-wide", 300, 100,
    f'<rect x="4" y="4" width="292" height="92" rx="16" {PH}/>{picture_glyph(70, 50, 52)}<text x="180" y="58" font-size="22" letter-spacing="3" {LABEL}>YOUR LOGO</text>',
    color=SLATE, category="placeholder", km="កន្លែងដាក់ស្លាកសញ្ញា (វែង)", en="Logo placeholder (wide)", width=0.3, tags="logo banner ស្លាកសញ្ញា")
svg("seal-placeholder", 100, 100,
    f'<circle cx="50" cy="50" r="46" {PH}/><circle cx="50" cy="50" r="34" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 4"/>'
    f'<text x="50" y="55" font-size="13" letter-spacing="2" {LABEL}>SEAL</text>',
    color=SLATE, category="placeholder", km="កន្លែងបោះត្រា", en="Seal placeholder", width=0.16, tags="seal stamp ត្រា")
svg("photo-placeholder", 75, 100,
    f'<rect x="3" y="3" width="69" height="94" rx="6" {PH}/><circle cx="37.5" cy="38" r="14" fill="currentColor" fill-opacity="0.45"/>'
    f'<path d="M12,86 C12,64 24,57 37.5,57 C51,57 63,64 63,86 Z" fill="currentColor" fill-opacity="0.45"/>',
    color=SLATE, category="placeholder", km="កន្លែងដាក់រូបថត ៣×៤", en="Photo placeholder (3×4)", width=0.15, tags="photo portrait រូបថត cv")
svg("image-placeholder", 160, 100,
    f'<rect x="3" y="3" width="154" height="94" rx="8" {PH}/>{picture_glyph(80, 50, 70)}',
    color=SLATE, category="placeholder", km="កន្លែងដាក់រូបភាព", en="Picture placeholder", width=0.45, tags="image picture រូបភាព")
svg("signature-placeholder", 240, 70,
    '<path d="M18,40 C30,18 40,18 38,34 C36,50 30,52 42,38 C54,24 58,30 56,40 C55,46 64,42 72,34 C80,26 84,30 82,38 C81,44 90,42 98,36" '
    'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-opacity="0.55"/>'
    '<path d="M10,56 L230,56" stroke="currentColor" stroke-width="1.6" stroke-dasharray="6 4"/>'
    '<path d="M10,46 l8,8 M18,46 l-8,8" stroke="currentColor" stroke-width="2"/>',
    color=SLATE, category="placeholder", km="កន្លែងចុះហត្ថលេខា", en="Signature line", width=0.3, tags="signature ហត្ថលេខា")
svg("qr-placeholder", 100, 100,
    ''.join(f'<rect x="{x}" y="{y}" width="26" height="26" rx="3" fill="none" stroke="currentColor" stroke-width="5"/><rect x="{x + 8}" y="{y + 8}" width="10" height="10" fill="currentColor"/>'
            for x, y in ((6, 6), (68, 6), (6, 68)))
    + ''.join(f'<rect x="{x}" y="{y}" width="7" height="7" fill="currentColor" fill-opacity="0.6"/>'
              for x, y in ((44, 8), (52, 18), (44, 30), (60, 44), (44, 52), (72, 52), (84, 60), (52, 64), (68, 72), (84, 84), (44, 84), (60, 88), (30, 46), (10, 46), (20, 56))),
    color=SLATE, category="placeholder", km="កន្លែងដាក់កូដ QR", en="QR code placeholder", width=0.12, tags="qr khqr code")

# ───────────────────────── Khmer symbols ─────────────────────────

svg("lotus", 120, 90, lotus_flower(60, 66, 58), category="emblem", km="ផ្កាឈូក", en="Lotus", width=0.16, tags="lotus ឈូក buddhist")
svg("lotus-bud", 60, 120,
    '<path d="M30,10 C44,26 48,52 30,78 C12,52 16,26 30,10 Z" fill="currentColor" fill-opacity="0.85"/>'
    '<path d="M30,78 C20,70 10,58 12,42 C18,54 24,62 30,70 Z M30,78 C40,70 50,58 48,42 C42,54 36,62 30,70 Z" fill="currentColor" fill-opacity="0.55"/>'
    '<path d="M30,78 C30,92 28,104 24,116" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'
    '<path d="M27,100 C16,98 8,104 6,112 C16,112 24,108 27,100 Z" fill="currentColor" fill-opacity="0.7"/>',
    category="emblem", km="ផ្កាឈូកក្ដោប", en="Lotus bud", width=0.07, tags="lotus bud ឈូក")


def angkor(w=200, h=110):
    towers = []
    for cx, base, top in ((100, 74, 8), (68, 78, 30), (132, 78, 30), (40, 84, 46), (160, 84, 46)):
        bw = 15 if cx == 100 else 12
        tiers = 4
        pts = []
        for t in range(tiers + 1):
            y = base - (base - top) * t / tiers
            half = bw * (1 - t / (tiers + 0.6))
            pts.append((y, half))
        d = f"M{cx - bw},{base} "
        for y, half in pts:
            d += f"L{fmt(cx - half)},{fmt(y)} "
        d += f"L{cx},{top - 6} "
        for y, half in reversed(pts):
            d += f"L{fmt(cx + half)},{fmt(y)} "
        d += f"L{cx + bw},{base} Z"
        towers.append(f'<path d="{d}" fill="currentColor"/>')
        for y, half in pts[1:-1]:
            towers.append(f'<path d="M{fmt(cx - half)},{fmt(y)} L{fmt(cx + half)},{fmt(y)}" stroke="#fff" stroke-opacity="0.35" stroke-width="1"/>')
    base = ('<path d="M18,84 L182,84 L188,92 L12,92 Z" fill="currentColor"/>'
            '<path d="M6,92 L194,92 L198,100 L2,100 Z" fill="currentColor" fill-opacity="0.85"/>'
            '<path d="M0,104 L200,104" stroke="currentColor" stroke-width="2"/>'
            '<path d="M20,108 L180,108" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.5"/>')
    return "".join(towers) + base


svg("angkor-wat", 200, 110, angkor(), category="emblem", km="ប្រាសាទអង្គរវត្ត", en="Angkor Wat", width=0.3, tags="angkor temple ប្រាសាទ")
svg("sugar-palm", 100, 140,
    '<path d="M48,56 C47,90 46,114 44,138 L56,138 C54,114 53,90 52,56 Z" fill="currentColor"/>'
    + ''.join(f'<path transform="translate(50,52) rotate({a})" d="M0,0 C-4,-14 -3,-30 0,-44 C3,-30 4,-14 0,0 Z" fill="currentColor" fill-opacity="{0.6 + 0.4 * (i % 2)}"/>'
              for i, a in enumerate(range(-100, 101, 20)))
    + '<circle cx="44" cy="60" r="4" fill="currentColor"/><circle cx="56" cy="61" r="4" fill="currentColor"/><circle cx="50" cy="64" r="4" fill="currentColor"/>'
    '<path d="M24,138 L76,138" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    category="emblem", km="ដើមត្នោត", en="Sugar palm", width=0.1, tags="palm tree ត្នោត")
svg("stupa", 80, 140,
    '<path d="M40,4 L42,30 L38,30 Z" fill="currentColor"/>'
    + ''.join(f'<ellipse cx="40" cy="{34 + i * 6}" rx="{4 + i * 1.6}" ry="2.6" fill="currentColor"/>' for i in range(5))
    + '<path d="M28,64 L52,64 L50,70 L30,70 Z" fill="currentColor"/>'
    '<path d="M30,70 C14,78 12,104 16,112 L64,112 C68,104 66,78 50,70 Z" fill="currentColor"/>'
    '<path d="M10,112 L70,112 L74,122 L6,122 Z M2,122 L78,122 L78,132 L2,132 Z" fill="currentColor" fill-opacity="0.85"/>'
    '<path d="M0,136 L80,136" stroke="currentColor" stroke-width="2"/>',
    category="emblem", km="ចេតិយ", en="Stupa", width=0.08, tags="stupa chedi pagoda ចេតិយ វត្ត")
svg("dharma-wheel", 100, 100,
    '<circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" stroke-width="6"/>'
    '<circle cx="50" cy="50" r="9" fill="currentColor"/>'
    + ''.join(f'<path transform="rotate({a} 50 50)" d="M48,41 L52,41 L51,12 L49,12 Z" fill="currentColor"/>'
              f'<circle transform="rotate({a} 50 50)" cx="50" cy="5" r="4.5" fill="currentColor"/>' for a in range(0, 360, 45)),
    category="emblem", km="ធម្មចក្រ", en="Dharma wheel", width=0.12, tags="dharma wheel buddhist ធម៌")
svg("kbach-medallion", 120, 120,
    '<circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="2"/>'
    '<circle cx="60" cy="60" r="50" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 3"/>'
    + ''.join(f'<path transform="rotate({a} 60 60)" d="M60,60 C52,46 52,28 60,14 C68,28 68,46 60,60 Z" fill="currentColor" fill-opacity="{0.9 if a % 90 == 0 else 0.55}"/>'
              for a in range(0, 360, 45))
    + '<circle cx="60" cy="60" r="10" fill="currentColor"/><circle cx="60" cy="60" r="5" fill="#fff" fill-opacity="0.6"/>',
    category="emblem", km="មេដាយក្បាច់ផ្កាឈូក", en="Kbach medallion", width=0.14, tags="medallion flower rosette ក្បាច់")


def naga():
    heads = []
    for i, a in enumerate((-56, -28, 0, 28, 56)):
        s = 1.0 if a == 0 else 0.9 if abs(a) == 28 else 0.8
        heads.append(f'<g transform="translate(70,104) rotate({a}) scale({s})">'
                     '<path d="M-9,0 C-11,-30 -13,-56 0,-74 C13,-56 11,-30 9,0 Z" fill="currentColor"/>'
                     '<path d="M0,-74 C-4,-82 -2,-90 4,-92 C2,-86 4,-80 0,-74 Z" fill="currentColor"/>'
                     '<circle cx="-3" cy="-56" r="2.2" fill="#fff"/><circle cx="3" cy="-56" r="2.2" fill="#fff"/></g>')
    body = '<path d="M30,104 C50,124 90,124 110,104 L104,104 C88,116 52,116 36,104 Z" fill="currentColor"/>'
    return "".join(heads) + body


svg("naga", 140, 125, naga(), category="emblem", km="នាគប្រាំក្បាល", en="Five-headed naga", width=0.16, tags="naga នាគ")
svg("mkot-crown", 80, 120,
    '<path d="M40,2 C42,14 44,22 46,30 L34,30 C36,22 38,14 40,2 Z" fill="currentColor"/>'
    + ''.join(f'<path d="M{40 - 8 - i * 4},{30 + i * 14} L{40 + 8 + i * 4},{30 + i * 14} L{40 + 10 + i * 4},{40 + i * 14} L{40 - 10 - i * 4},{40 + i * 14} Z" fill="currentColor" fill-opacity="{0.95 - i * 0.1}"/>'
              f'<circle cx="40" cy="{35 + i * 14}" r="2.2" fill="#fff" fill-opacity="0.6"/>' for i in range(4))
    + '<path d="M18,86 L62,86 C66,96 64,108 58,116 L22,116 C16,108 14,96 18,86 Z" fill="currentColor"/>'
    '<path d="M22,98 L58,98" stroke="#fff" stroke-opacity="0.45" stroke-width="2"/>',
    category="emblem", km="មកុដ", en="Crown (mkot)", width=0.08, tags="crown royal មកុដ")


svg("flag-cambodia", 300, 200,
    '<rect width="300" height="200" fill="#032EA1"/><rect y="50" width="300" height="100" fill="#E00025"/>'
    '<g transform="translate(90,50) scale(0.6,0.82)">' + angkor().replace("currentColor", "#fff") + "</g>",
    color="#032EA1", recolor=False, category="emblem", km="ទង់ជាតិខ្មែរ", en="Flag of Cambodia", width=0.14, tags="flag ទង់ជាតិ")

# ───────────────────────── Kbach ornaments ─────────────────────────


def corner_body():
    parts = [
        '<path d="M6,6 L120,6 M6,6 L6,120" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
        '<path d="M14,14 L96,14 M14,14 L14,96" stroke="currentColor" stroke-width="1.2"/>',
        '<path d="M6,6 C30,14 34,34 22,40 C14,44 10,36 16,32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
        '<path d="M6,6 C14,30 34,34 40,22 C44,14 36,10 32,16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
        flame(30, 30, 0.95, 135), flame(54, 14, 0.62, 90), flame(14, 54, 0.62, 180),
        flame(78, 12, 0.42, 92), flame(12, 78, 0.42, 178),
        '<circle cx="24" cy="24" r="3.4" fill="currentColor"/>',
        '<circle cx="104" cy="6" r="3" fill="currentColor"/><circle cx="6" cy="104" r="3" fill="currentColor"/>',
    ]
    return "".join(parts)


for name, km_pos, en_pos, t in (
    ("kbach-corner-tl", "កំពូលឆ្វេង", "top left", ""),
    ("kbach-corner-tr", "កំពូលស្ដាំ", "top right", 'transform="translate(128,0) scale(-1,1)"'),
    ("kbach-corner-bl", "បាតឆ្វេង", "bottom left", 'transform="translate(0,128) scale(1,-1)"'),
    ("kbach-corner-br", "បាតស្ដាំ", "bottom right", 'transform="translate(128,128) scale(-1,-1)"'),
):
    svg(name, 128, 128, f"<g {t}>{corner_body()}</g>", category="ornament", km=f"ជ្រុងក្បាច់ ({km_pos})", en=f"Kbach corner ({en_pos})",
        width=0.14, tags="corner kbach ក្បាច់ ជ្រុង")


def divider_scrolls(cx, cy, length, center):
    half = []
    for side in (-1, 1):
        x0 = cx + side * 26
        x1 = cx + side * length
        half.append(f'<path d="M{fmt(x0)},{cy} L{fmt(x1)},{cy}" stroke="currentColor" stroke-width="1.8"/>')
        half.append(f'<path d="M{fmt(x0)},{cy} C{fmt(x0 + side * 14)},{cy - 16} {fmt(x0 + side * 34)},{cy - 14} {fmt(x0 + side * 32)},{cy - 4} '
                    f'C{fmt(x0 + side * 30)},{cy + 4} {fmt(x0 + side * 22)},{cy + 2} {fmt(x0 + side * 24)},{cy - 3}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>')
        half.append(f'<path d="M{fmt(x0)},{cy} C{fmt(x0 + side * 14)},{cy + 16} {fmt(x0 + side * 34)},{cy + 14} {fmt(x0 + side * 32)},{cy + 4} '
                    f'C{fmt(x0 + side * 30)},{cy - 4} {fmt(x0 + side * 22)},{cy - 2} {fmt(x0 + side * 24)},{cy + 3}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>')
        half.append(f'<circle cx="{fmt(x1)}" cy="{cy}" r="2.6" fill="currentColor"/>')
        half.append(flame(x0 + side * 52, cy, 0.38, 90 * side))
    return "".join(half) + center


svg("kbach-divider", 300, 40, divider_scrolls(150, 20, 140, lotus_flower(150, 26, 20)), category="ornament",
    km="បន្ទាត់ខណ្ឌក្បាច់", en="Kbach divider", width=0.5, tags="divider kbach ក្បាច់")
svg("kbach-crest", 200, 60,
    lotus_flower(100, 44, 34) + scroll(78, 46, 1.0, 0, True) + scroll(122, 46, 1.0, 0, False)
    + flame(52, 48, 0.55, -70) + flame(148, 48, 0.55, 70)
    + '<path d="M40,52 L160,52" stroke="currentColor" stroke-width="1.6"/><circle cx="36" cy="52" r="2.6" fill="currentColor"/><circle cx="164" cy="52" r="2.6" fill="currentColor"/>',
    category="ornament", km="ក្បាច់ក្បាលលិខិត", en="Kbach header crest", width=0.3, tags="crest header kbach ❧❀☙")
svg("kbach-flame-band", 400, 40,
    '<path d="M0,36 L400,36 M0,4 L400,4" stroke="currentColor" stroke-width="1.6"/>'
    + "".join(flame(20 + i * 40, 34, 0.6, 0) + flame(40 + i * 40, 6, 0.4, 180) for i in range(10)),
    category="ornament", km="ខ្សែក្បាច់ភ្ញី", en="Flame-leaf band", width=0.8, tags="band border kbach ភ្ញី")
svg("kbach-floral-spray", 160, 160,
    '<path d="M10,150 C40,120 70,96 112,70 C130,58 142,40 150,12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'
    + flame(40, 122, 0.7, 45) + flame(70, 98, 0.7, -10) + flame(96, 82, 0.6, 60) + flame(124, 58, 0.6, 5) + flame(140, 34, 0.5, 70)
    + scroll(54, 112, 0.7, -40) + scroll(110, 74, 0.6, -60, True)
    + lotus_flower(150, 22, 16),
    category="ornament", km="ផ្កាក្បាច់ជ្រុង", en="Floral spray", width=0.2, tags="flower spray corner invitation")
svg("kbach-vertical-band", 40, 400,
    '<path d="M4,0 L4,400 M36,0 L36,400" stroke="currentColor" stroke-width="1.6"/>'
    + "".join(flame(20, 30 + i * 40, 0.55, 0 if i % 2 else 180) for i in range(10)),
    category="ornament", km="ខ្សែក្បាច់បញ្ឈរ", en="Vertical kbach band", width=0.05, tags="border side band")

# ───────────────────────── frames ─────────────────────────

NS = ' vector-effect="non-scaling-stroke"'
svg("frame-double", 210, 297,
    f'<rect x="4" y="4" width="202" height="289" fill="none" stroke="currentColor" stroke-width="3"{NS}/>'
    f'<rect x="9" y="9" width="192" height="279" fill="none" stroke="currentColor" stroke-width="1"{NS}/>',
    stretch=True, category="frame", km="ស៊ុមបន្ទាត់ពីរ", en="Double-line frame", width=1.0, tags="frame border ស៊ុម")
svg("frame-rounded", 210, 297,
    f'<rect x="5" y="5" width="200" height="287" rx="14" fill="none" stroke="currentColor" stroke-width="2.5"{NS}/>',
    stretch=True, category="frame", km="ស៊ុមជ្រុងមូល", en="Rounded frame", width=1.0, tags="frame border rounded")


def kbach_frame(w, h):
    s = 0.42
    c = corner_body()
    corners = (f'<g transform="translate(4,4) scale({s})">{c}</g>'
               f'<g transform="translate({w - 4},4) scale(-{s},{s})">{c}</g>'
               f'<g transform="translate(4,{h - 4}) scale({s},-{s})">{c}</g>'
               f'<g transform="translate({w - 4},{h - 4}) scale(-{s},-{s})">{c}</g>')
    lines = (f'<rect x="6.5" y="6.5" width="{w - 13}" height="{h - 13}" fill="none" stroke="currentColor" stroke-width="1.4"/>'
             f'<rect x="10" y="10" width="{w - 20}" height="{h - 20}" fill="none" stroke="currentColor" stroke-width="0.6"/>')
    mids = (f'<g transform="translate({w / 2},4)">{lotus_flower(0, 9, 9)}</g>'
            f'<g transform="translate({w / 2},{h - 4}) scale(1,-1)">{lotus_flower(0, 9, 9)}</g>')
    return lines + corners + mids


svg("frame-kbach-portrait", 210, 297, kbach_frame(210, 297), category="frame", km="ស៊ុមក្បាច់ (បញ្ឈរ)", en="Kbach frame (portrait)",
    width=1.0, tags="frame kbach ស៊ុម ក្បាច់")
svg("frame-kbach-landscape", 297, 210, kbach_frame(297, 210), category="frame", km="ស៊ុមក្បាច់ (ផ្ដេក)", en="Kbach frame (landscape)",
    width=1.0, tags="frame kbach certificate landscape")


def certificate_frame(w=297, h=210):
    band = (f'<rect x="6" y="6" width="{w - 12}" height="{h - 12}" fill="none" stroke="currentColor" stroke-width="5"/>'
            f'<rect x="13" y="13" width="{w - 26}" height="{h - 26}" fill="none" stroke="currentColor" stroke-width="1"/>'
            f'<rect x="17" y="17" width="{w - 34}" height="{h - 34}" fill="none" stroke="currentColor" stroke-width="0.5" stroke-dasharray="1.5 2.5"/>')
    rosettes = "".join(
        f'<g transform="translate({x},{y})"><circle r="9" fill="currentColor"/>'
        + "".join(f'<path transform="rotate({a})" d="M0,0 C-3,-5 -3,-9 0,-13 C3,-9 3,-5 0,0 Z" fill="currentColor"/>' for a in range(0, 360, 45))
        + '<circle r="4" fill="#fff" fill-opacity="0.7"/></g>'
        for x, y in ((13, 13), (w - 13, 13), (13, h - 13), (w - 13, h - 13)))
    return band + rosettes


svg("frame-certificate", 297, 210, certificate_frame(), category="frame", km="ស៊ុមវិញ្ញាបនបត្រ", en="Certificate frame",
    width=1.0, tags="certificate frame award វិញ្ញាបនបត្រ")
svg("frame-oval-photo", 90, 120,
    '<ellipse cx="45" cy="60" rx="40" ry="54" fill="none" stroke="currentColor" stroke-width="4"/>'
    '<ellipse cx="45" cy="60" rx="34" ry="48" fill="none" stroke="currentColor" stroke-width="1"/>'
    + flame(45, 12, 0.35, 0) + flame(45, 108, 0.35, 180) + '<circle cx="5" cy="60" r="3" fill="currentColor"/><circle cx="85" cy="60" r="3" fill="currentColor"/>',
    category="frame", km="ស៊ុមរូបថតរាងពងក្រពើ", en="Oval photo frame", width=0.2, tags="photo frame oval wedding funeral")

# ───────────────────────── dividers ─────────────────────────

svg("divider-line", 300, 6, f'<path d="M0,3 L300,3" stroke="currentColor" stroke-width="2"{NS}/>', stretch=True,
    category="divider", km="បន្ទាត់", en="Line", width=0.6, tags="line divider rule")
svg("divider-double", 300, 10, f'<path d="M0,2 L300,2" stroke="currentColor" stroke-width="2.5"{NS}/><path d="M0,8 L300,8" stroke="currentColor" stroke-width="1"{NS}/>',
    stretch=True, category="divider", km="បន្ទាត់ពីរ", en="Double line", width=0.6, tags="double line divider")
svg("divider-lotus", 300, 36,
    '<path d="M10,22 L124,22 M176,22 L290,22" stroke="currentColor" stroke-width="1.8"/>'
    '<circle cx="8" cy="22" r="3" fill="currentColor"/><circle cx="292" cy="22" r="3" fill="currentColor"/>' + lotus_flower(150, 28, 22),
    category="divider", km="បន្ទាត់ផ្កាឈូក", en="Lotus divider", width=0.45, tags="lotus divider")
svg("divider-diamond", 300, 20,
    '<path d="M0,10 L136,10 M164,10 L300,10" stroke="currentColor" stroke-width="1.6"/>'
    '<path d="M150,1 L159,10 L150,19 L141,10 Z" fill="currentColor"/><path d="M128,10 l4,-4 4,4 -4,4 Z M164,10 l4,-4 4,4 -4,4 Z" fill="currentColor"/>',
    category="divider", km="បន្ទាត់ពេជ្រ", en="Diamond divider", width=0.45, tags="diamond divider")
svg("divider-dots", 300, 16,
    "".join(f'<circle cx="{110 + i * 13.3}" cy="8" r="{3.4 if i == 3 else 2.2}" fill="currentColor"/>' for i in range(7))
    + '<path d="M0,8 L96,8 M204,8 L300,8" stroke="currentColor" stroke-width="1.2"/>',
    category="divider", km="បន្ទាត់ចំណុច", en="Dotted divider", width=0.45, tags="dots divider")
svg("divider-flourish", 300, 40, divider_scrolls(150, 20, 120, '<path d="M150,10 L156,20 L150,30 L144,20 Z" fill="currentColor"/>'),
    category="divider", km="បន្ទាត់ក្បាច់រួញ", en="Flourish divider", width=0.45, tags="flourish divider ❧")

# ───────────────────────── seals & ribbons ─────────────────────────


def rosette():
    pts = []
    n = 24
    for i in range(n * 2):
        r = 46 if i % 2 == 0 else 40
        a = math.pi * i / n
        pts.append(f"{fmt(50 + r * math.sin(a))},{fmt(50 - r * math.cos(a))}")
    return (f'<path d="M34,78 L24,118 L36,110 L44,122 L50,84 Z M66,78 L76,118 L64,110 L56,122 L50,84 Z" fill="currentColor" fill-opacity="0.8"/>'
            f'<polygon points="{" ".join(pts)}" fill="currentColor"/>'
            '<circle cx="50" cy="50" r="33" fill="none" stroke="#fff" stroke-width="1.5" stroke-opacity="0.8"/>'
            '<circle cx="50" cy="50" r="28" fill="none" stroke="#fff" stroke-width="0.8" stroke-opacity="0.8" stroke-dasharray="2 2"/>'
            '<path d="M50,34 l4.7,9.6 10.6,1.5 -7.7,7.5 1.8,10.5 -9.4,-5 -9.4,5 1.8,-10.5 -7.7,-7.5 10.6,-1.5 Z" fill="#fff" fill-opacity="0.85"/>')


svg("rosette-seal", 100, 124, rosette(), category="badge", km="ត្រាខ្សែបូរង្វាន់", en="Award rosette", width=0.14, tags="award seal rosette certificate")
svg("ribbon-banner", 300, 70,
    '<path d="M0,22 L40,22 L40,62 L0,62 L14,42 Z M300,22 L260,22 L260,62 L300,62 L286,42 Z" fill="currentColor" fill-opacity="0.7"/>'
    '<path d="M40,62 L56,54 L56,62 Z M260,62 L244,54 L244,62 Z" fill="currentColor" fill-opacity="0.45"/>'
    '<path d="M30,8 L270,8 L270,54 L30,54 Z" fill="currentColor"/>'
    '<path d="M36,14 L264,14 M36,48 L264,48" stroke="#fff" stroke-opacity="0.55" stroke-width="1.2"/>',
    color=CRIMSON, category="badge", km="ខ្សែបូចំណងជើង", en="Title ribbon", width=0.5, tags="ribbon banner title")


def starburst():
    pts = []
    for i in range(32):
        r = 48 if i % 2 == 0 else 38
        a = math.pi * i / 16
        pts.append(f"{fmt(50 + r * math.sin(a))},{fmt(50 - r * math.cos(a))}")
    return f'<polygon points="{" ".join(pts)}" fill="currentColor"/><circle cx="50" cy="50" r="30" fill="none" stroke="#fff" stroke-width="1.6" stroke-opacity="0.8"/>'


svg("starburst", 100, 100, starburst(), color=CRIMSON, category="badge", km="ស្លាកផ្កាយ", en="Starburst badge", width=0.12, tags="badge star sale new")
svg("laurel-wreath", 140, 100,
    '<path d="M70,94 C36,92 14,70 12,30 M70,94 C104,92 126,70 128,30" fill="none" stroke="currentColor" stroke-width="2.4"/>'
    + "".join(f'<ellipse transform="translate({fmt(70 - 58 * math.sin(math.radians(t)))},{fmt(94 - 64 * (1 - math.cos(math.radians(t))))}) rotate({fmt(-t - 30)})" rx="4.5" ry="10" fill="currentColor"/>'
              f'<ellipse transform="translate({fmt(70 + 58 * math.sin(math.radians(t)))},{fmt(94 - 64 * (1 - math.cos(math.radians(t))))}) rotate({fmt(t + 30)})" rx="4.5" ry="10" fill="currentColor"/>'
              for t in range(16, 90, 11)),
    category="badge", km="កម្រងស្លឹកឈើ", en="Laurel wreath", width=0.2, tags="laurel wreath award")
svg("corner-ribbon", 100, 100,
    '<path d="M30,0 L56,0 L100,44 L100,70 Z" fill="currentColor"/><path d="M36,0 L42,0 L100,58 L100,64 Z" fill="#fff" fill-opacity="0.45"/>',
    color=CRIMSON, category="badge", km="ខ្សែបូជ្រុង", en="Corner ribbon", width=0.12, tags="corner ribbon")

# ───────────────────────── ceremony ─────────────────────────

svg("candles-incense", 120, 120,
    '<path d="M20,52 L32,52 L32,112 L20,112 Z M88,52 L100,52 L100,112 L88,112 Z" fill="currentColor" fill-opacity="0.75"/>'
    '<path d="M26,30 C20,40 22,48 26,50 C30,48 32,40 26,30 Z M94,30 C88,40 90,48 94,50 C98,48 100,40 94,30 Z" fill="currentColor"/>'
    '<path d="M52,112 L56,40 M60,112 L60,36 M68,112 L64,40" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'
    '<path d="M56,38 C52,30 60,24 56,16 M60,34 C64,26 56,18 62,8 M64,38 C68,30 62,22 68,14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.55"/>'
    '<path d="M40,104 L80,104 L76,116 L44,116 Z" fill="currentColor"/>'
    '<path d="M8,116 L112,116" stroke="currentColor" stroke-width="2"/>',
    category="ceremony", km="ទៀន និងធូប", en="Candles and incense", width=0.15, tags="candle incense buddhist merit ទៀន ធូប បុណ្យ")
svg("lotus-candle", 100, 110,
    '<path d="M44,22 L56,22 L56,62 L44,62 Z" fill="currentColor" fill-opacity="0.75"/>'
    '<path d="M50,2 C44,12 45,18 50,20 C55,18 56,12 50,2 Z" fill="currentColor"/>' + lotus_flower(50, 96, 46),
    category="ceremony", km="ទៀនលើផ្កាឈូក", en="Lotus candle", width=0.12, tags="lotus candle merit funeral បុណ្យ")
svg("wedding-hearts", 140, 100,
    '<path d="M56,92 C20,66 6,46 10,28 C14,10 38,6 52,24 C66,6 90,10 94,28 C98,46 84,66 56,92 Z" fill="currentColor" fill-opacity="0.85"/>'
    '<path d="M86,92 C50,66 36,46 40,28 C44,10 68,6 82,24 C96,6 120,10 124,28 C128,46 114,66 86,92 Z" fill="none" stroke="currentColor" stroke-width="5"/>',
    color=CRIMSON, category="ceremony", km="បេះដូងមង្គលការ", en="Wedding hearts", width=0.14, tags="wedding hearts love អាពាហ៍ពិពាហ៍")
svg("wedding-garland", 300, 90,
    '<path d="M10,10 C80,86 220,86 290,10" fill="none" stroke="currentColor" stroke-width="2.2"/>'
    + "".join(f'<circle cx="{fmt(10 + 280 * t)}" cy="{fmt(10 + 4 * 76 * t * (1 - t) * 0.83 * 3 / 3)}" r="{5 if i % 2 else 7}" fill="currentColor" fill-opacity="{0.6 if i % 2 else 0.95}"/>'
              for i, t in enumerate([j / 14 for j in range(15)]))
    + '<path d="M10,10 L10,40 M290,10 L290,40" stroke="currentColor" stroke-width="2"/>'
    + flame(10, 48, 0.4, 180) + flame(290, 48, 0.4, 180),
    color=CRIMSON, category="ceremony", km="កម្រងផ្កា", en="Flower garland", width=0.5, tags="garland flowers wedding celebration")
svg("khmer-house", 120, 110,
    '<path d="M60,6 L112,52 L100,52 L60,18 L20,52 L8,52 Z" fill="currentColor"/>'
    '<path d="M60,6 L60,0 M112,52 C116,48 118,44 118,40 M8,52 C4,48 2,44 2,40" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'
    '<path d="M24,52 L96,52 L96,96 L24,96 Z" fill="currentColor" fill-opacity="0.75"/>'
    '<path d="M52,70 L68,70 L68,96 L52,96 Z" fill="#fff" fill-opacity="0.7"/><path d="M32,62 L44,62 L44,74 L32,74 Z M76,62 L88,62 L88,74 L76,74 Z" fill="#fff" fill-opacity="0.7"/>'
    '<path d="M16,96 L104,96 L104,102 L16,102 Z" fill="currentColor"/><path d="M20,102 L20,110 M100,102 L100,110 M60,102 L60,110" stroke="currentColor" stroke-width="3"/>',
    category="ceremony", km="ផ្ទះខ្មែរ", en="Khmer house", width=0.15, tags="house housewarming ឡើងផ្ទះ")
svg("offering-tray", 100, 120,
    '<path d="M50,4 C56,22 70,44 72,62 L28,62 C30,44 44,22 50,4 Z" fill="currentColor" fill-opacity="0.85"/>'
    + "".join(f'<path d="M{fmt(50 - (6 + i * 5.5))},{20 + i * 10} L{fmt(50 + (6 + i * 5.5))},{20 + i * 10}" stroke="#fff" stroke-opacity="0.55" stroke-width="1.4"/>' for i in range(4))
    + '<path d="M18,62 L82,62 L76,74 L24,74 Z" fill="currentColor"/>'
    '<path d="M42,74 L58,74 L56,96 L44,96 Z" fill="currentColor" fill-opacity="0.8"/>'
    '<path d="M28,96 L72,96 L76,104 L24,104 Z" fill="currentColor"/>',
    category="ceremony", km="បាយសី / ស្លាធម៌", en="Offering tray (bay sei)", width=0.12, tags="offering bay sei kathen ceremony បាយសី")
svg("buddhist-flag", 300, 180,
    "".join(f'<rect x="{i * 50}" y="0" width="50" height="180" fill="{c}"/>' for i, c in enumerate(("#0F4C9E", "#F2C318", "#C8102E", "#FFFFFF", "#F07C14")))
    + "".join(f'<rect x="250" y="{i * 36}" width="50" height="36" fill="{c}"/>' for i, c in enumerate(("#0F4C9E", "#F2C318", "#C8102E", "#FFFFFF", "#F07C14")))
    + '<rect x="0.5" y="0.5" width="299" height="179" fill="none" stroke="#9CA3AF"/>',
    color="#0F4C9E", recolor=False, category="ceremony", km="ទង់ព្រះពុទ្ធសាសនា", en="Buddhist flag", width=0.16, tags="buddhist flag ពុទ្ធសាសនា")
svg("mourning-ribbon", 80, 110,
    '<path d="M40,46 C28,26 10,22 10,38 C10,50 26,52 40,46 Z M40,46 C52,26 70,22 70,38 C70,50 54,52 40,46 Z" fill="currentColor"/>'
    '<path d="M36,44 L18,104 L30,96 L36,108 L44,50 Z M44,44 L62,104 L50,96 L44,108 L36,50 Z" fill="currentColor"/>'
    '<circle cx="40" cy="46" r="6" fill="currentColor"/>',
    color="#111111", category="ceremony", km="ខ្សែបូកាន់ទុក្ខ", en="Mourning ribbon", width=0.08, tags="mourning funeral ribbon បុណ្យសព")

# ───────────────────────── icons ─────────────────────────

IC = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
ICONS = {
    "icon-phone": ("ទូរស័ព្ទ", "Phone", f'<path {IC} d="M6.6 3h3l1.6 4-2 1.3a10.5 10.5 0 0 0 5.5 5.5l1.3-2 4 1.6v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.6 5.2 2 2 0 0 1 6.6 3z"/>'),
    "icon-email": ("អ៊ីមែល", "Email", f'<rect x="3" y="5" width="18" height="14" rx="2" {IC}/><path {IC} d="M3.5 6.5 12 13l8.5-6.5"/>'),
    "icon-location": ("ទីតាំង", "Location", f'<path {IC} d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5" {IC}/>'),
    "icon-globe": ("គេហទំព័រ", "Website", f'<circle cx="12" cy="12" r="9" {IC}/><path {IC} d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>'),
    "icon-calendar": ("កាលបរិច្ឆេទ", "Calendar", f'<rect x="3.5" y="5" width="17" height="15" rx="2" {IC}/><path {IC} d="M3.5 10h17M8 3v4M16 3v4"/>'),
    "icon-clock": ("ម៉ោង", "Clock", f'<circle cx="12" cy="12" r="9" {IC}/><path {IC} d="M12 7v5l3 2"/>'),
    "icon-user": ("មនុស្ស", "Person", f'<circle cx="12" cy="8" r="4" {IC}/><path {IC} d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'),
    "icon-building": ("អគារ", "Building", f'<path {IC} d="M4 21V5l8-2v18M12 8l8 2v11M3 21h18M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2"/>'),
    "icon-check": ("សញ្ញាធីក", "Check mark", f'<circle cx="12" cy="12" r="9" {IC}/><path {IC} d="m8 12.5 2.8 2.8L16.5 9"/>'),
    "icon-star": ("ផ្កាយ", "Star", f'<path {IC} d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
    "icon-facebook": ("Facebook", "Facebook", f'<rect x="3" y="3" width="18" height="18" rx="4" {IC}/><path {IC} d="M15 8h-1.5A2 2 0 0 0 11.5 10v11M9 13h5"/>'),
    "icon-telegram": ("Telegram", "Telegram", f'<path {IC} d="M21 4 3 11l6 2 2 6 3-4 5 4z"/><path {IC} d="m9 13 9-6"/>'),
}
for name, (km, en, body) in ICONS.items():
    svg(name, 24, 24, body, color=ICON, category="icon", km=km, en=en, width=0.04, tags=f"icon {en.lower()} {km}")

CATEGORIES = [
    {"id": "placeholder", "km": "ស្លាកសញ្ញា និងកន្លែងដាក់រូប", "en": "Logos & placeholders"},
    {"id": "emblem", "km": "និមិត្តសញ្ញាខ្មែរ", "en": "Khmer symbols"},
    {"id": "ornament", "km": "ក្បាច់ខ្មែរ", "en": "Kbach ornaments"},
    {"id": "frame", "km": "ស៊ុម", "en": "Frames & borders"},
    {"id": "divider", "km": "បន្ទាត់ខណ្ឌ", "en": "Dividers"},
    {"id": "badge", "km": "ត្រារង្វាន់ និងខ្សែបូ", "en": "Seals & ribbons"},
    {"id": "ceremony", "km": "ពិធីបុណ្យ", "en": "Ceremonies"},
    {"id": "icon", "km": "រូបតំណាង", "en": "Icons"},
]
(OUT / "manifest.json").write_text(json.dumps({"categories": CATEGORIES, "elements": MANIFEST}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(len(MANIFEST), "elements")
