"""Pictures placed in documents: the built-in elements and the owner's uploads.

Built-in elements are SVG files drawn for Sastra AI (assets/elements/, listed in manifest.json):
ornaments, frames, dividers, icons and placeholders for a logo, a seal or a photo. No real
government emblem, seal or ministry logo ships with the app; an institution uploads its own.
A recolourable element paints with `currentColor`, so its colour is the root's `color`
attribute, which a document can change.

Uploads are PNG, JPEG or WebP pictures, re-encoded on arrival (PNG keeps transparency, JPEG stays
JPEG, WebP becomes PNG so Word can embed it) and stored as <workspace>/<owner>/assets/<id>.<ext>.
SVG uploads are refused: an SVG can carry scripts.

Image shapes point at a picture with `src`: "element:<name>" or "asset:<id>".
"""
import base64
import hashlib
import io
import json
import logging
import re
import shutil
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from services.workspace_files import (
    UploadRejected,
    _inside_root,
    _owner_segment,
    _SAFE_SEGMENT,
    inspect_upload,
    workspace_root,
)

logger = logging.getLogger("cambo.services.workspace_assets")

ELEMENTS_DIR = Path(__file__).resolve().parent.parent / "assets" / "elements"
ELEMENT_NAME = re.compile(r"^[a-z0-9-]{1,64}$")
ASSET_ID = re.compile(r"^[a-f0-9]{32}$")
SRC = re.compile(r"^(?:element:[a-z0-9-]{1,64}|asset:[a-f0-9]{32})$")

MAX_ASSET_BYTES = 8 * 1024 * 1024
# Bigger pictures are scaled down: a logo never needs more, and documents stay light.
MAX_ASSET_SIDE = 2000
MAX_ASSETS_PER_OWNER = 200

_ROOT_COLOR = re.compile(r'(<svg\b[^>]*?\scolor=")([^"]*)(")', re.S)
_VIEWBOX = re.compile(r'viewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"')
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


# ---------------------------------------------------------------- built-in elements

@lru_cache(maxsize=1)
def elements_manifest() -> Dict[str, Any]:
    """{"categories": [...], "elements": [{name, category, km, en, recolor, stretch, width, aspect}]}.

    `aspect` (width / height) comes from each SVG's viewBox; `width` is the share of the page's
    width the element takes when inserted."""
    path = ELEMENTS_DIR / "manifest.json"
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except Exception as e:  # pragma: no cover - a broken manifest is a packaging error
        logger.error("Element manifest unreadable: %s", e)
        return {"categories": [], "elements": []}
    elements = []
    for item in raw.get("elements", []):
        name = item.get("name", "")
        if not ELEMENT_NAME.match(name):
            continue
        svg = _read_element(name)
        if svg is None:
            logger.warning("Element %s is listed but has no SVG file", name)
            continue
        m = _VIEWBOX.search(svg)
        aspect = float(m.group(3)) / float(m.group(4)) if m and float(m.group(4)) > 0 else 1.0
        elements.append({
            "name": name,
            "category": item.get("category", "ornament"),
            "km": item.get("km", name),
            "en": item.get("en", name),
            "recolor": bool(item.get("recolor", True)),
            "stretch": bool(item.get("stretch", False)),
            "width": float(item.get("width", 0.25)),
            "aspect": round(aspect, 4),
            "tags": item.get("tags", ""),
        })
    return {"categories": raw.get("categories", []), "elements": elements}


def _read_element(name: str) -> Optional[str]:
    if not ELEMENT_NAME.match(name or ""):
        return None
    path = ELEMENTS_DIR / f"{name}.svg"
    try:
        return path.read_text(encoding="utf-8")
    except OSError:
        return None


def element_path(name: str) -> Optional[Path]:
    if not ELEMENT_NAME.match(name or ""):
        return None
    path = ELEMENTS_DIR / f"{name}.svg"
    return path if path.is_file() else None


def element_svg(name: str, color: Optional[str] = None) -> Optional[str]:
    """An element's SVG, in `color` when given (recolourable elements paint with currentColor)."""
    svg = _read_element(name)
    if svg is None:
        return None
    if color and _HEX.match(color):
        if _ROOT_COLOR.search(svg):
            svg = _ROOT_COLOR.sub(lambda m: f"{m.group(1)}{color}{m.group(3)}", svg, count=1)
        else:
            svg = svg.replace("<svg", f'<svg color="{color}"', 1)
    return svg


def svg_data_uri(svg: str) -> str:
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode("ascii")


# ---------------------------------------------------------------- uploads

def asset_storage_path(owner_id: str, asset_id: str, mime_type: str) -> str:
    if not ASSET_ID.match(asset_id or "") or not _SAFE_SEGMENT.match(asset_id):
        raise ValueError("Invalid asset id")
    ext = "png" if mime_type == "image/png" else "jpg"
    return f"{_owner_segment(owner_id)}/assets/{asset_id}.{ext}"


def resolve_asset_path(storage_path: str) -> Path:
    return _inside_root(workspace_root() / storage_path)


def normalize_asset(data: bytes) -> Tuple[bytes, str, int, int]:
    """Check an uploaded picture and re-encode it. Returns (bytes, mime, width, height).

    Raises UploadRejected for anything but a readable PNG, JPEG or WebP image."""
    if not data:
        raise UploadRejected(400, "The file is empty.")
    if len(data) > MAX_ASSET_BYTES:
        raise UploadRejected(413, f"The picture is too large; the limit is {MAX_ASSET_BYTES // (1024 * 1024)} MB.")
    info = inspect_upload(data)
    if info.mime_type not in ("image/png", "image/jpeg", "image/webp"):
        raise UploadRejected(415, "Upload a PNG, JPEG or WebP picture.")

    from PIL import Image, ImageOps

    with Image.open(io.BytesIO(data)) as src:
        img = ImageOps.exif_transpose(src)
        img.load()
    if max(img.size) > MAX_ASSET_SIDE:
        img.thumbnail((MAX_ASSET_SIDE, MAX_ASSET_SIDE), Image.LANCZOS)
    has_alpha = img.mode in ("RGBA", "LA", "PA") or (img.mode == "P" and "transparency" in img.info)
    out = io.BytesIO()
    if info.mime_type == "image/jpeg" and not has_alpha:
        img.convert("RGB").save(out, "JPEG", quality=90, optimize=True)
        mime = "image/jpeg"
    else:
        img.convert("RGBA" if has_alpha else "RGB").save(out, "PNG", optimize=True)
        mime = "image/png"
    return out.getvalue(), mime, img.width, img.height


def write_asset(storage_path: str, data: bytes) -> Path:
    path = resolve_asset_path(storage_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".part")
    tmp.write_bytes(data)
    tmp.replace(path)
    return path


def delete_asset_file(storage_path: Optional[str]) -> None:
    if not storage_path:
        return
    try:
        resolve_asset_path(storage_path).unlink(missing_ok=True)
    except (OSError, ValueError) as e:
        logger.warning("Could not delete asset %s: %s", storage_path, e)


def asset_ids_in(content: Optional[Dict[str, Any]]) -> List[str]:
    """The uploads a document's image shapes point at."""
    ids: List[str] = []
    pages = content.get("pages") if isinstance(content, dict) else None
    for page in pages if isinstance(pages, list) else []:
        shapes = page.get("shapes") if isinstance(page, dict) else None
        for s in shapes if isinstance(shapes, list) else []:
            src = s.get("src") if isinstance(s, dict) and s.get("kind") == "image" else None
            if isinstance(src, str) and src.startswith("asset:") and ASSET_ID.match(src[6:]) and src[6:] not in ids:
                ids.append(src[6:])
    return ids


# ---------------------------------------------------------------- pictures for exports

class ImageSource:
    """Turns an image shape's `src` into something an export can embed.

    `assets` maps the owner's upload ids to their files (looked up before the export runs, so an
    export only ever reads the document owner's own uploads)."""

    def __init__(self, assets: Optional[Dict[str, Path]] = None):
        self.assets = assets or {}

    def data_uri(self, src: str, color: Optional[str] = None) -> Optional[str]:
        """For the PDF (HTML) export."""
        if src.startswith("element:"):
            svg = element_svg(src[8:], color)
            return svg_data_uri(svg) if svg else None
        path = self.assets.get(src[6:]) if src.startswith("asset:") else None
        if path is None or not path.is_file():
            return None
        mime = "image/png" if path.suffix == ".png" else "image/jpeg"
        return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode("ascii")

    def raster(self, src: str, color: Optional[str], width_px: float, height_px: float, stretch: bool) -> Optional[Path]:
        """A PNG or JPEG file for the Word export (Word can't embed SVG on its own)."""
        if src.startswith("asset:"):
            path = self.assets.get(src[6:])
            return path if path is not None and path.is_file() else None
        if src.startswith("element:"):
            svg = element_svg(src[8:], color)
            return rasterize_svg(svg, width_px, height_px, stretch) if svg else None
        return None


def _chrome_bin() -> Optional[str]:
    try:
        from services.doc_generator import CHROME_BIN
    except Exception:  # pragma: no cover
        return None
    return CHROME_BIN or None


def rasterize_svg(svg: str, width_px: float, height_px: float, stretch: bool = False) -> Optional[Path]:
    """The SVG drawn at twice the size on paper, as a transparent PNG (cached by content and size).

    Uses the headless Chrome the PDF export already needs. None when Chrome is missing or fails:
    the Word file is then written without that picture rather than not at all."""
    w = max(1, min(4000, int(round(width_px))))
    h = max(1, min(4000, int(round(height_px))))
    key = hashlib.sha256(f"{w}x{h}:{int(stretch)}:{svg}".encode("utf-8")).hexdigest()[:40]
    cache_dir = workspace_root() / ".cache" / "elements"
    out = cache_dir / f"{key}.png"
    if out.is_file():
        return out
    chrome = _chrome_bin()
    if not chrome:
        return None
    cache_dir.mkdir(parents=True, exist_ok=True)
    fit = "fill" if stretch else "contain"
    page = (
        '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}'
        f'img{{display:block;width:{w}px;height:{h}px;object-fit:{fit}}}</style></head>'
        f'<body><img src="{svg_data_uri(svg)}"></body></html>'
    )
    with tempfile.TemporaryDirectory() as tmp:
        html_path = Path(tmp) / "element.html"
        html_path.write_text(page, encoding="utf-8")
        shot = Path(tmp) / "shot.png"
        cmd = [
            chrome, "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
            "--hide-scrollbars", "--default-background-color=00000000", "--force-device-scale-factor=2",
            f"--window-size={w},{h}", f"--screenshot={shot}", html_path.as_uri(),
        ]
        try:
            subprocess.run(cmd, check=True, timeout=30, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except Exception as e:
            logger.warning("Could not draw an element for Word: %s", e)
            return None
        if not shot.is_file():
            return None
        # The temp folder and the data volume can be different filesystems: copy, then swap in.
        part = out.with_name(out.name + ".part")
        shutil.copyfile(shot, part)
        part.replace(out)
    return out
