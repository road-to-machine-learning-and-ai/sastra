"""Workspace uploads on disk: validation, storage, and per-page parts for transcription.

Originals live at <workspace dir>/<owner>/<file id>/original.<ext>. Only the
relative part is stored in the database, and every path is checked to stay
inside the workspace directory.
"""
import hashlib
import io
import logging
import re
import shutil
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

from config import settings

logger = logging.getLogger("cambo.services.workspace_files")

MAX_PDF_PAGES = 30
EXTENSIONS = {
    "application/pdf": "pdf",
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
}
# Gemini rejects requests with more than ~20 MB of inline data.
MAX_INLINE_BYTES = 18 * 1024 * 1024
# Larger images are scaled down before transcription (boxes are relative, so
# this doesn't move them). Gemini downsamples big images anyway.
MAX_IMAGE_SIDE = 4096
# Images whose longest side is below this are upscaled before transcription so
# small/faint Khmer glyphs are large enough for the vision model to read.
OCR_UPSCALE_TARGET = 2048
# Never upscale by more than this factor (a tiny icon shouldn't explode in size).
OCR_MAX_UPSCALE = 3.0

_SAFE_SEGMENT = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class UploadRejected(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


@dataclass
class UploadInfo:
    mime_type: str
    page_count: int
    width: Optional[int] = None
    height: Optional[int] = None


@dataclass
class PagePart:
    data: bytes
    mime_type: str
    width: Optional[int]
    height: Optional[int]


# ---------------------------------------------------------------- validation

def sniff_mime(data: bytes) -> Optional[str]:
    """The real type from the file's magic bytes (extension and Content-Type are ignored)."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    # PDF readers accept the header anywhere in the first 1 KB.
    if b"%PDF-" in data[:1024]:
        return "application/pdf"
    return None


def _open_pdf(data: bytes):
    from pypdf import PdfReader
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            try:
                ok = reader.decrypt("")
            except Exception:
                ok = 0
            if not ok:
                raise UploadRejected(400, "This PDF is password-protected. Remove the password and upload it again.")
        return reader
    except UploadRejected:
        raise
    except Exception as e:
        logger.info("Unreadable PDF upload: %s", e)
        raise UploadRejected(400, "This PDF could not be read; it may be damaged.")


def inspect_upload(data: bytes) -> UploadInfo:
    """Validate an upload's type and contents. Raises UploadRejected (415/400)."""
    if not data:
        raise UploadRejected(400, "The file is empty.")
    mime = sniff_mime(data)
    if mime is None:
        raise UploadRejected(415, "Unsupported file type. Upload a PDF, PNG, JPEG or WebP file.")

    if mime == "application/pdf":
        reader = _open_pdf(data)
        try:
            pages = len(reader.pages)
        except Exception:
            raise UploadRejected(400, "This PDF could not be read; it may be damaged.")
        if pages < 1:
            raise UploadRejected(400, "This PDF has no pages.")
        if pages > MAX_PDF_PAGES:
            raise UploadRejected(
                400, f"This PDF has {pages} pages; the limit is {MAX_PDF_PAGES}. Split it into smaller files."
            )
        return UploadInfo(mime_type=mime, page_count=pages)

    from PIL import Image
    try:
        with Image.open(io.BytesIO(data)) as img:
            img.verify()  # must come straight after open
        with Image.open(io.BytesIO(data)) as img:
            width, height = _oriented_size(img)
            fmt = (img.format or "").upper()
    except Image.DecompressionBombError:
        raise UploadRejected(400, "This image is too large (too many pixels).")
    except Exception as e:
        logger.info("Unreadable image upload: %s", e)
        raise UploadRejected(400, "This image could not be read; it may be damaged.")
    if {"PNG": "image/png", "JPEG": "image/jpeg", "WEBP": "image/webp"}.get(fmt) != mime:
        raise UploadRejected(400, "This image could not be read; it may be damaged.")
    return UploadInfo(mime_type=mime, page_count=1, width=width, height=height)


def clean_display_name(name: Optional[str], mime_type: str) -> str:
    """A safe display name: no directories, control characters or surrounding space."""
    name = (name or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(c for c in name if unicodedata.category(c)[0] != "C").strip()
    if not name or name in (".", ".."):
        name = f"Untitled.{EXTENSIONS[mime_type]}"
    return name[:200]


# ---------------------------------------------------------------- storage

def workspace_root() -> Path:
    return settings.workspace_path.resolve()


def _owner_segment(owner_id: str) -> str:
    if _SAFE_SEGMENT.match(owner_id or ""):
        return owner_id
    return "u" + hashlib.sha256((owner_id or "").encode("utf-8")).hexdigest()[:32]


def _inside_root(path: Path) -> Path:
    root = workspace_root()
    resolved = path.resolve()
    if resolved == root or not resolved.is_relative_to(root):
        raise ValueError(f"Path escapes the workspace directory: {path}")
    return resolved


def storage_path_for(owner_id: str, file_id: str, mime_type: str) -> str:
    if not _SAFE_SEGMENT.match(file_id or ""):
        raise ValueError("Invalid file id")
    return f"{_owner_segment(owner_id)}/{file_id}/original.{EXTENSIONS[mime_type]}"


def resolve_storage_path(storage_path: str) -> Path:
    return _inside_root(workspace_root() / storage_path)


def write_original(storage_path: str, data: bytes) -> Path:
    path = resolve_storage_path(storage_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".part")
    tmp.write_bytes(data)
    tmp.replace(path)
    return path


def read_original(storage_path: str) -> bytes:
    return resolve_storage_path(storage_path).read_bytes()


def delete_stored(storage_path: Optional[str]) -> None:
    """Remove a file's directory (<owner>/<file id>/) and the owner dir if now empty."""
    if not storage_path:
        return
    try:
        file_dir = resolve_storage_path(storage_path).parent
        owner_dir = file_dir.parent
        # Only ever <root>/<owner>/<file id>: never the root or an owner directory.
        if owner_dir.parent != workspace_root():
            raise ValueError(f"Unexpected storage path: {storage_path}")
        shutil.rmtree(file_dir, ignore_errors=True)
        try:
            owner_dir.rmdir()
        except OSError:
            pass
    except Exception as e:
        logger.error("Could not delete workspace file %s: %s", storage_path, e)


THUMB_SIZE = (320, 320)


def thumbnail_for(storage_path: str, mime_type: str) -> Optional[Path]:
    """A small WebP preview stored next to the original (made once, then reused).

    None for PDFs: rendering PDF pages needs a renderer the server doesn't have,
    so the file list shows an icon for them instead.
    """
    if mime_type == "application/pdf":
        return None
    from PIL import Image, ImageOps

    original = resolve_storage_path(storage_path)
    thumb = _inside_root(original.with_name("thumb.webp"))
    if thumb.is_file() and thumb.stat().st_mtime >= original.stat().st_mtime:
        return thumb
    with Image.open(original) as img:
        img = ImageOps.exif_transpose(img)  # match what the browser shows
        img.thumbnail(THUMB_SIZE)
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGB")
        tmp = thumb.with_name("thumb.webp.part")
        img.save(tmp, "WEBP", quality=75)
        tmp.replace(thumb)
    return thumb


# ---------------------------------------------------------------- pages for transcription

_ROTATED_ORIENTATIONS = (5, 6, 7, 8)


def _orientation(img) -> int:
    try:
        return int(img.getexif().get(0x0112, 1) or 1)
    except Exception:
        return 1


def _oriented_size(img) -> tuple:
    """Size as displayed: browsers apply the EXIF rotation, so the editor sees this."""
    w, h = img.size
    return (h, w) if _orientation(img) in _ROTATED_ORIENTATIONS else (w, h)


def _enhance_for_ocr(img):
    """Improve a rasterised page for OCR: upscale small scans, boost contrast,
    sharpen, and flatten to grayscale.

    Returns (image, width, height) where width/height are the displayed size of
    the returned image (boxes are relative, so only the aspect ratio matters for
    paper-size detection). Grayscale + autocontrast + a light sharpen make faint
    or low-resolution Khmer text far more legible to the vision model without
    changing the layout.
    """
    from PIL import Image, ImageOps, ImageFilter

    img = ImageOps.exif_transpose(img)
    width, height = img.size

    # Upscale small images (phone photos, thumbnails) so glyphs are large enough
    # to read. Cap the factor so a tiny icon doesn't become a multi-megapixel blob.
    longest = max(width, height)
    if longest < OCR_UPSCALE_TARGET:
        factor = min(OCR_UPSCALE_TARGET / longest, OCR_MAX_UPSCALE)
        if factor > 1.15:  # only bother when it's a meaningful gain
            new_size = (max(1, round(width * factor)), max(1, round(height * factor)))
            img = img.resize(new_size, Image.LANCZOS)
            width, height = new_size

    # Flatten transparency onto white (a page scan has no real transparency).
    if img.mode in ("RGBA", "LA", "P", "PA"):
        rgba = img.convert("RGBA")
        img = Image.new("RGB", rgba.size, "white")
        img.paste(rgba, mask=rgba.getchannel("A"))
    elif img.mode != "L":
        img = img.convert("L")  # grayscale is all OCR needs and compresses well

    # Normalise levels (handles uneven lighting / faded scans) then sharpen edges.
    img = ImageOps.autocontrast(img, cutoff=1)
    img = img.filter(ImageFilter.SHARPEN)

    return img, width, height


def _image_part(data: bytes, mime_type: str) -> PagePart:
    from PIL import Image

    with Image.open(io.BytesIO(data)) as img:
        oriented = _oriented_size(img)
        already_ok = (
            len(data) <= MAX_INLINE_BYTES
            and max(oriented) <= MAX_IMAGE_SIDE
            and _orientation(img) == 1
            and max(oriented) >= OCR_UPSCALE_TARGET
        )
        if already_ok:
            return PagePart(data, mime_type, img.size[0], img.size[1])

        # Rotate as displayed, upscale/enhance for OCR, shrink if still too big.
        img, width, height = _enhance_for_ocr(img)
        if max(width, height) > MAX_IMAGE_SIDE:
            img.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE))
            width, height = img.size
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=90)
    return PagePart(buf.getvalue(), "image/jpeg", width, height)


# A PDF page drawn as an image for an AI service that reads images but not PDFs: its long side, in pixels.
PDF_RENDER_LONG_SIDE = 2400


def render_pdf_page(data: bytes, long_side: int = PDF_RENDER_LONG_SIDE) -> PagePart:
    """A one-page PDF (from split_pages) drawn as a JPEG, upright as displayed (its /Rotate applied)."""
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(data)
    try:
        page = pdf[0]
        width, height = page.get_size()
        scale = min(long_side, MAX_IMAGE_SIDE) / max(width, height, 1)
        img = page.render(scale=scale).to_pil().convert("RGB")
    finally:
        pdf.close()
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return PagePart(buf.getvalue(), "image/jpeg", img.size[0], img.size[1])


def pdf_page_size(page) -> tuple:
    """A PDF page's displayed size in points (crop box, /Rotate applied), or (None, None)."""
    try:
        box = page.cropbox
        width, height = abs(float(box.width)), abs(float(box.height))
        if int(page.rotation or 0) % 180 == 90:
            width, height = height, width
        if width >= 1 and height >= 1:
            return round(width), round(height)
    except Exception:
        pass
    return None, None


def split_pages(data: bytes, mime_type: str) -> List[PagePart]:
    """One part per page: single-page PDFs for a PDF (sized in points), the (maybe
    downscaled) image otherwise (sized in pixels as displayed)."""
    if mime_type != "application/pdf":
        return [_image_part(data, mime_type)]
    from pypdf import PdfWriter
    reader = _open_pdf(data)
    parts: List[PagePart] = []
    for page in reader.pages:
        writer = PdfWriter()
        writer.add_page(page)
        buf = io.BytesIO()
        writer.write(buf)
        width, height = pdf_page_size(page)
        parts.append(PagePart(buf.getvalue(), "application/pdf", width, height))
    return parts
