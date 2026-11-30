"""Files workspace: folders, uploads, transcription, editor saves, export, AI helpers.

The contract (paths, bodies, JSON shapes) is
frontend/src/features/workspace/types.ts. Everything is private to its owner:
another user's ids return 404, like routes/documents.py.
"""
import logging
import math
import re
from pathlib import Path
from typing import Annotated, List, Literal, Optional, Union

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, PrivateAttr, field_validator, model_validator

from config import settings
from routes.auth import require_user
from services import workspace_ai, workspace_assets, workspace_export
from services.workspace_content import (
    MAX_TABLE_COLS,
    MAX_TABLE_ROWS,
    SAFE_COLOR,
    TableError,
    count_words,
    normalize_table_grid,
    sanitize_html,
)
from services.workspace_files import (
    UploadRejected,
    clean_display_name,
    delete_stored,
    inspect_upload,
    resolve_storage_path,
    storage_path_for,
    write_original,
)
from services.workspace_store import VersionConflict, new_id, workspace_repo

logger = logging.getLogger("cambo.routes.workspace")
router = APIRouter(prefix="/api/workspace", tags=["workspace"])

MAX_PAGES = 30
MAX_BLOCKS_PER_PAGE = 2000
MAX_BLOCK_HTML = 20_000
MAX_TOTAL_HTML = 4_000_000  # block html + table cell html, whole document
MAX_CELL_HTML = 10_000
MAX_TOTAL_CELLS = 50_000
MAX_SHAPES_PER_PAGE = 200
MAX_AI_TEXT = 8000
MAX_AI_INSTRUCTION = 500


# ---------------------------------------------------------------- request models

def _clean_name(value: str, max_len: int) -> str:
    value = re.sub(r"[\x00-\x1f\x7f]", "", value or "").strip()
    if not value:
        raise ValueError("Name can't be empty.")
    if len(value) > max_len:
        raise ValueError(f"Name is too long (max {max_len} characters).")
    return value


class FolderBody(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        return _clean_name(v, 120)


class FilePatch(BaseModel):
    name: Optional[str] = None
    folder_id: Optional[str] = Field(None, max_length=64)
    # Let this file and the owner's corrections be used to improve Khmer reading.
    training_consent: Optional[bool] = None

    @field_validator("name")
    @classmethod
    def _name(cls, v: Optional[str]) -> Optional[str]:
        return None if v is None else _clean_name(v, 200)


def _num(lo: float, hi: float):
    """A number in [lo, hi] that keeps its JSON form (15 stays 15, 1.65 stays 1.65)."""
    return Union[
        Annotated[int, Field(ge=math.ceil(lo), le=math.floor(hi))],
        Annotated[float, Field(ge=lo, le=hi, allow_inf_nan=False)],
    ]


Color = Annotated[str, Field(max_length=64, pattern=SAFE_COLOR.pattern)]
PaperSize = Literal["A3", "A4", "A5", "B5", "Letter", "Legal"]  # = workspace_content.PAPER_SIZES_MM
DocStyleId = Literal[
    "official-state",
    "ministry-kbach",
    "royal-gold",
    "ceremonial-crimson",
    "modern-corporate",
    "academic-editorial",
    "palm-heritage",
    "stone-stele",
    "kraing-black",
]


def _unit_box(v: Optional[List[float]]) -> Optional[List[float]]:
    """[x, y, width, height] with finite numbers, each clamped to 0..1."""
    if v is None:
        return None
    if len(v) != 4 or not all(math.isfinite(n) for n in v):
        raise ValueError("box must be [x, y, width, height] with numbers from 0 to 1.")
    return [min(max(float(n), 0.0), 1.0) for n in v]


def _frame_box(v: Optional[List[float]]) -> Optional[List[float]]:
    """A free-layout block's [x, y, width, height] on the paper: finite numbers, a little beyond
    the sheet allowed (text taller than the page, a box nudged past an edge)."""
    if v is None:
        return None
    if len(v) != 4 or not all(math.isfinite(n) for n in v):
        raise ValueError("frame must be [x, y, width, height] as fractions of the paper.")
    x, y, w, h = (float(n) for n in v)
    if w <= 0:
        raise ValueError("A frame needs a width.")
    return [round(min(max(x, -0.5), 1.5), 5), round(min(max(y, -0.5), 3.0), 5),
            round(min(w, 1.5), 5), round(min(max(h, 0.0), 3.0), 5)]


class BlockStyleIn(BaseModel):
    # Unknown keys are dropped rather than rejected.
    model_config = ConfigDict(extra="ignore")

    fontFamily: Optional[str] = Field(None, max_length=200, pattern=r"^[\w\s,\"'.-]*$")
    fontSize: Optional[_num(1, 400)] = None
    fontWeight: Optional[_num(1, 1000)] = None
    italic: Optional[bool] = None
    underline: Optional[bool] = None
    align: Optional[Literal["left", "center", "right", "justify"]] = None
    color: Optional[Color] = None
    highlight: Optional[Color] = None
    lineHeight: Optional[_num(0.1, 10)] = None
    letterSpacing: Optional[_num(-100, 1000)] = None
    spacingAfter: Optional[_num(-500, 2000)] = None
    spacingBefore: Optional[_num(0, 200)] = None
    indent: Optional[_num(0, 400)] = None


class TableCellIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    html: str = Field("", max_length=MAX_CELL_HTML)
    colspan: Optional[int] = Field(None, ge=1, le=MAX_TABLE_COLS)
    rowspan: Optional[int] = Field(None, ge=1, le=MAX_TABLE_ROWS)
    covered: Optional[bool] = None
    header: Optional[bool] = None


class TableIn(BaseModel):
    """A full grid (covered positions included), checked and normalised by
    services.workspace_content.normalize_table_grid."""

    model_config = ConfigDict(extra="ignore")

    rows: List[Annotated[List[TableCellIn], Field(max_length=MAX_TABLE_COLS)]] = Field(..., max_length=MAX_TABLE_ROWS)
    colWidths: Optional[List[_num(1e-6, 1e6)]] = Field(None, max_length=1000)
    # No lines: for laying things out side by side (signatures, label and value).
    borderless: Optional[bool] = None
    _grid: List[List[dict]] = PrivateAttr(default_factory=list)

    @model_validator(mode="after")
    def _check_grid(self):
        try:
            self._grid = normalize_table_grid([[c.model_dump() for c in row] for row in self.rows])
        except TableError as e:
            raise ValueError(str(e))
        if self.colWidths is not None and len(self.colWidths) != len(self._grid[0]):
            self.colWidths = None  # wrong length = equal widths
        return self

    def stored(self) -> dict:
        out: dict = {"rows": self._grid}
        if self.colWidths is not None:
            out["colWidths"] = list(self.colWidths)
        if self.borderless:
            out["borderless"] = True
        return out

    def html_size(self) -> int:
        return sum(len(c.html) for row in self.rows for c in row)

    def cell_count(self) -> int:
        return sum(len(row) for row in self.rows)


class BlockIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1, max_length=64, pattern=r"^[\w.:-]+$")
    type: Literal["title", "heading", "body", "caption", "list_item", "table"]
    html: str = Field("", max_length=MAX_BLOCK_HTML)
    box: Optional[List[float]] = None
    # Free layout (like a slide): the block's place on the new paper. None = it flows like a paragraph.
    frame: Optional[List[float]] = None
    script: Literal["khmer", "latin", "mixed"]
    style: BlockStyleIn = Field(default_factory=BlockStyleIn)
    table: Optional[TableIn] = None
    # Words the OCR wasn't sure of, highlighted until the user marks them as checked.
    uncertain: Optional[List[Annotated[str, Field(min_length=1, max_length=100)]]] = Field(None, max_length=30)

    @field_validator("box")
    @classmethod
    def _box(cls, v: Optional[List[float]]) -> Optional[List[float]]:
        return _unit_box(v)

    @field_validator("frame")
    @classmethod
    def _frame(cls, v: Optional[List[float]]) -> Optional[List[float]]:
        return _frame_box(v)

    @model_validator(mode="after")
    def _table_only_for_tables(self):
        if self.type == "table":
            if self.table is None:
                raise ValueError('A block of type "table" needs a table: {rows: [[cell, ...], ...]}.')
            self.html = ""
        else:
            self.table = None  # only table blocks carry a table
        return self


class ShapeIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1, max_length=64, pattern=r"^[\w.:-]+$")
    kind: Literal["rect", "ellipse", "line", "image"]
    box: List[float]
    stroke: Color
    # Images: the colour of a recolourable element (None keeps its own colours).
    fill: Optional[Color] = None
    # Images: a border when above 0.
    strokeWidth: _num(0, 20)
    flip: Optional[bool] = None
    # Images only: the picture ("element:<name>" built in, or "asset:<id>" uploaded), how see-through
    # it is, whether it sits behind the text (a watermark), and whether it stretches to its box.
    src: Optional[str] = Field(None, max_length=80, pattern=workspace_assets.SRC.pattern)
    opacity: Optional[_num(0.05, 1)] = None
    behind: Optional[bool] = None
    stretch: Optional[bool] = None

    @field_validator("box")
    @classmethod
    def _box(cls, v: List[float]) -> List[float]:
        return _unit_box(v)

    @model_validator(mode="after")
    def _picture(self):
        if self.kind == "image":
            if not self.src:
                raise ValueError('An image needs a src: "element:<name>" or "asset:<id>".')
            if self.src.startswith("element:") and workspace_assets.element_path(self.src[8:]) is None:
                raise ValueError(f"There is no element called {self.src[8:]!r}.")
        else:
            self.src = self.opacity = self.behind = self.stretch = None
        return self


class PageIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    index: int = Field(..., ge=0, le=999)
    width: Optional[_num(1, 100_000)] = None
    height: Optional[_num(1, 100_000)] = None
    blocks: List[BlockIn] = Field(default_factory=list, max_length=MAX_BLOCKS_PER_PAGE)
    shapes: Optional[List[ShapeIn]] = Field(None, max_length=MAX_SHAPES_PER_PAGE)


class PaperIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    size: PaperSize
    orientation: Literal["portrait", "landscape"]
    margin: _num(5, 40)
    style: Optional[DocStyleId] = None


class ContentIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    pages: List[PageIn] = Field(..., max_length=MAX_PAGES)
    paper: Optional[PaperIn] = None

    @model_validator(mode="after")
    def _total_size(self):
        blocks = [b for p in self.pages for b in p.blocks]
        total = sum(len(b.html) + (b.table.html_size() if b.table else 0) for b in blocks)
        cells = sum(b.table.cell_count() for b in blocks if b.table)
        if total > MAX_TOTAL_HTML or cells > MAX_TOTAL_CELLS:
            raise ValueError("The document is too large to save.")
        return self


class SaveBody(BaseModel):
    content: ContentIn
    base_version: int = Field(..., ge=0)


class DocumentBody(BaseModel):
    """A new document written in the editor, e.g. from a template."""

    name: str
    content: ContentIn

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        return _clean_name(v, 200)


class ExportBody(BaseModel):
    format: Literal["docx", "pdf", "md"]


class RewriteBody(BaseModel):
    text: str
    instruction: Optional[str] = None


class TranslateBody(BaseModel):
    text: str
    target: Literal["km", "en", "fr", "zh"]


def _stored_block(b: BlockIn) -> dict:
    out = {
        "id": b.id,
        "type": b.type,
        "html": sanitize_html(b.html),
        "box": b.box,
        "script": b.script,
        "style": b.style.model_dump(exclude_unset=True),
    }
    if b.table is not None:
        out["table"] = b.table.stored()
    if b.uncertain:
        out["uncertain"] = list(dict.fromkeys(b.uncertain))
    if b.frame is not None:
        out["frame"] = b.frame
    return out


def _stored_shape(s: ShapeIn) -> dict:
    out = {"id": s.id, "kind": s.kind, "box": s.box, "stroke": s.stroke, "fill": s.fill, "strokeWidth": s.strokeWidth}
    if s.flip is not None:
        out["flip"] = s.flip
    if s.kind == "image":
        out["src"] = s.src
        for key in ("opacity", "behind", "stretch"):
            value = getattr(s, key)
            if value is not None:
                out[key] = value
    return out


def _stored_content(content: ContentIn) -> dict:
    """Validated content -> stored JSON, with every block's and table cell's html sanitised.
    Optional parts (shapes, paper) are stored only when sent."""
    pages = []
    for p in content.pages:
        page = {"index": p.index, "width": p.width, "height": p.height, "blocks": [_stored_block(b) for b in p.blocks]}
        if p.shapes is not None:
            page["shapes"] = [_stored_shape(s) for s in p.shapes]
        pages.append(page)
    out: dict = {"pages": pages}
    if content.paper is not None:
        out["paper"] = content.paper.model_dump(exclude_none=True)
    return out


# ---------------------------------------------------------------- helpers

def _not_found(what: str = "File") -> HTTPException:
    return HTTPException(status_code=404, detail=f"{what} not found")


async def _owned_file(user: dict, file_id: str) -> dict:
    rec = await workspace_repo.get_file(user["id"], file_id)
    if rec is None:
        raise _not_found()
    return rec


def _check_ai_text(text: str) -> str:
    if not text or not text.strip():
        raise HTTPException(status_code=400, detail="There is no text to process.")
    if len(text) > MAX_AI_TEXT:
        raise HTTPException(
            status_code=400,
            detail=f"The text is too long ({len(text)} characters); the limit is {MAX_AI_TEXT}. Select a shorter passage.",
        )
    return text


def _export_title(name: str) -> str:
    """The file name without extension, minus characters that are markup in the PDF template."""
    stem = Path(name).stem if "." in name else name
    stem = re.sub(r"[<>&\"'`\\]", "", stem)
    stem = re.sub(r"\s+", " ", stem).strip()
    return stem[:120] or "Transcription"


# ---------------------------------------------------------------- folders

@router.get("/folders")
async def list_folders(user: dict = Depends(require_user)):
    return await workspace_repo.list_folders(user["id"])


@router.post("/folders")
async def create_folder(body: FolderBody, user: dict = Depends(require_user)):
    return await workspace_repo.create_folder(user["id"], body.name)


@router.patch("/folders/{folder_id}")
async def rename_folder(folder_id: str, body: FolderBody, user: dict = Depends(require_user)):
    folder = await workspace_repo.rename_folder(user["id"], folder_id, body.name)
    if folder is None:
        raise _not_found("Folder")
    return folder


@router.delete("/folders/{folder_id}")
async def delete_folder(folder_id: str, user: dict = Depends(require_user)):
    paths = await workspace_repo.delete_folder(user["id"], folder_id)
    if paths is None:
        raise _not_found("Folder")
    for p in paths:
        await run_in_threadpool(delete_stored, p)
    return {"status": "ok"}


@router.get("/folders/{folder_id}/files")
async def list_files(folder_id: str, user: dict = Depends(require_user)):
    if await workspace_repo.get_folder(user["id"], folder_id) is None:
        raise _not_found("Folder")
    return await workspace_repo.list_files(user["id"], folder_id)


@router.post("/folders/{folder_id}/files")
async def upload_file(
    folder_id: str,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    user: dict = Depends(require_user),
):
    owner = user["id"]
    if await workspace_repo.get_folder(owner, folder_id) is None:
        raise _not_found("Folder")

    limit = settings.max_document_bytes
    data = await file.read(limit + 1)
    if not data:
        raise HTTPException(status_code=400, detail="The file is empty.")
    if len(data) > limit:
        raise HTTPException(status_code=413, detail=f"The file is too large; the limit is {settings.max_document_mb} MB.")
    try:
        info = await run_in_threadpool(inspect_upload, data)
    except UploadRejected as e:
        raise HTTPException(status_code=e.status_code, detail=e.detail)

    file_id = new_id()
    storage_path = storage_path_for(owner, file_id, info.mime_type)
    await run_in_threadpool(write_original, storage_path, data)
    try:
        record = await workspace_repo.create_file(
            file_id=file_id,
            owner_id=owner,
            folder_id=folder_id,
            name=clean_display_name(file.filename, info.mime_type),
            mime_type=info.mime_type,
            size_bytes=len(data),
            storage_path=storage_path,
            page_count=info.page_count,
        )
    except Exception:
        await run_in_threadpool(delete_stored, storage_path)
        raise
    background_tasks.add_task(workspace_ai.run_transcription, file_id)
    return record


@router.post("/folders/{folder_id}/documents")
async def create_document(folder_id: str, body: DocumentBody, user: dict = Depends(require_user)):
    """A document written in the editor (a template or a blank page): ready to edit at once,
    with no uploaded original."""
    owner = user["id"]
    if await workspace_repo.get_folder(owner, folder_id) is None:
        raise _not_found("Folder")
    content = _stored_content(body.content)
    if not content["pages"]:
        raise HTTPException(status_code=400, detail="A document needs at least one page.")
    return await workspace_repo.create_document(
        file_id=new_id(), owner_id=owner, folder_id=folder_id, name=body.name,
        content=content, word_count=count_words(content),
    )


# ---------------------------------------------------------------- files

@router.get("/files")
async def list_all_files(user: dict = Depends(require_user)):
    """Every file across all of the user's folders (newest first)."""
    return await workspace_repo.list_all_files(user["id"])


@router.get("/files/{file_id}")
async def get_file(file_id: str, user: dict = Depends(require_user)):
    rec = await _owned_file(user, file_id)
    return {"file": rec["file"], "content": rec["content"]}


@router.get("/files/{file_id}/original")
async def get_original(file_id: str, user: dict = Depends(require_user)):
    rec = await _owned_file(user, file_id)
    if not rec["storage_path"]:
        raise _not_found("Original file")  # written in the editor
    try:
        path = resolve_storage_path(rec["storage_path"])
    except ValueError:
        raise _not_found("Original file")
    if not path.is_file():
        raise _not_found("Original file")
    return FileResponse(
        path,
        media_type=rec["file"]["mime_type"],
        filename=rec["file"]["name"],
        content_disposition_type="inline",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox",
        },
    )


@router.get("/files/{file_id}/thumbnail")
async def get_thumbnail(file_id: str, user: dict = Depends(require_user)):
    """Small WebP preview of an image file for the file list (404 for PDFs)."""
    from fastapi.concurrency import run_in_threadpool
    from services.workspace_files import thumbnail_for

    rec = await _owned_file(user, file_id)
    if not rec["storage_path"]:
        raise _not_found("Thumbnail")
    try:
        path = await run_in_threadpool(thumbnail_for, rec["storage_path"], rec["file"]["mime_type"])
    except (ValueError, OSError):
        path = None
    if not path:
        raise _not_found("Thumbnail")
    return FileResponse(
        path,
        media_type="image/webp",
        headers={"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff"},
    )


@router.patch("/files/{file_id}")
async def update_file(file_id: str, body: FilePatch, user: dict = Depends(require_user)):
    owner = user["id"]
    if body.folder_id is not None and await workspace_repo.get_folder(owner, body.folder_id) is None:
        raise _not_found("Folder")
    if body.training_consent:
        rec = await _owned_file(user, file_id)
        if not rec["storage_path"]:
            raise HTTPException(status_code=409, detail="A document written here has no scan to learn Khmer reading from.")
    updated = await workspace_repo.update_file(
        owner, file_id, name=body.name, folder_id=body.folder_id, training_consent=body.training_consent
    )
    if updated is None:
        raise _not_found()
    return updated


@router.put("/files/{file_id}/content")
async def save_content(file_id: str, body: SaveBody, user: dict = Depends(require_user)):
    content = _stored_content(body.content)
    try:
        result = await workspace_repo.save_content(
            user["id"], file_id, content, body.base_version, count_words(content)
        )
    except VersionConflict as e:
        raise HTTPException(status_code=409, detail=str(e))
    if result is None:
        raise _not_found()
    return result


@router.post("/files/{file_id}/transcribe")
async def retranscribe(file_id: str, background_tasks: BackgroundTasks, user: dict = Depends(require_user)):
    rec = await _owned_file(user, file_id)
    if not rec["storage_path"]:
        raise HTTPException(status_code=409, detail="This document was written here, so there is no scan to read again.")
    res = await workspace_repo.restart_transcription(user["id"], file_id, workspace_ai.STALE_PROCESSING_SECONDS)
    if res is None:
        raise _not_found()
    if res["started"]:
        background_tasks.add_task(workspace_ai.run_transcription, file_id)
    return res["file"]


@router.post("/files/{file_id}/export")
async def export_file(file_id: str, body: ExportBody, user: dict = Depends(require_user)):
    """Word and PDF reproduce the new paper (services/workspace_export.py);
    Markdown is the text with tables."""
    rec = await _owned_file(user, file_id)
    if not workspace_export.has_text(rec["content"]):
        raise HTTPException(status_code=409, detail="This file has no text to export yet.")
    from services.request_context import current_user

    current_user.set(user)
    title = _export_title(rec["file"]["name"])
    # Only the owner's own uploads can appear in their export.
    stored = await workspace_repo.asset_paths(user["id"], workspace_assets.asset_ids_in(rec["content"]))
    assets = {}
    for asset_id, storage_path in stored.items():
        try:
            assets[asset_id] = workspace_assets.resolve_asset_path(storage_path)
        except ValueError:
            continue
    images = workspace_assets.ImageSource(assets)
    try:
        meta = await run_in_threadpool(workspace_export.export_content, rec["content"], title, body.format, images)
    except Exception as e:
        logger.exception("Workspace export failed: %s", e)
        raise HTTPException(status_code=500, detail="The export failed. Try again or choose another format.")
    return {"download_url": meta["download_url"], "filename": meta["filename"]}


@router.delete("/files/{file_id}")
async def delete_file(file_id: str, user: dict = Depends(require_user)):
    path = await workspace_repo.delete_file(user["id"], file_id)
    if path is None:
        raise _not_found()
    await run_in_threadpool(delete_stored, path)
    return {"status": "ok"}



# ---------------------------------------------------------------- pictures for documents

@router.get("/elements")
async def list_elements(user: dict = Depends(require_user)):
    """The built-in elements (ornaments, frames, dividers, icons, placeholders), by category."""
    return workspace_assets.elements_manifest()


@router.get("/elements/{name}.svg")
async def get_element(name: str):
    """A built-in element's SVG. Public: the files ship with the app and an <img> can't send a token."""
    path = workspace_assets.element_path(name)
    if path is None:
        raise _not_found("Element")
    return FileResponse(
        path,
        media_type="image/svg+xml",
        headers={
            "Cache-Control": "public, max-age=86400",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
        },
    )


@router.get("/assets")
async def list_assets(user: dict = Depends(require_user)):
    return await workspace_repo.list_assets(user["id"])


@router.post("/assets")
async def upload_asset(file: UploadFile = File(...), user: dict = Depends(require_user)):
    """Add a picture (a logo, a signature, a photo) to the owner's uploads."""
    owner = user["id"]
    if await workspace_repo.count_assets(owner) >= workspace_assets.MAX_ASSETS_PER_OWNER:
        raise HTTPException(
            status_code=409,
            detail=f"You have {workspace_assets.MAX_ASSETS_PER_OWNER} uploads, the most allowed. Delete some first.",
        )
    data = await file.read(workspace_assets.MAX_ASSET_BYTES + 1)
    try:
        encoded, mime, width, height = await run_in_threadpool(workspace_assets.normalize_asset, data)
    except UploadRejected as e:
        raise HTTPException(status_code=e.status_code, detail=e.detail)
    asset_id = new_id()
    storage_path = workspace_assets.asset_storage_path(owner, asset_id, mime)
    await run_in_threadpool(workspace_assets.write_asset, storage_path, encoded)
    name = (file.filename or "").replace("\\", "/").rsplit("/", 1)[-1].strip()[:200] or "Picture"
    try:
        return await workspace_repo.create_asset(
            asset_id=asset_id, owner_id=owner, name=name, mime_type=mime, width=width, height=height,
            size_bytes=len(encoded), storage_path=storage_path,
        )
    except Exception:
        await run_in_threadpool(workspace_assets.delete_asset_file, storage_path)
        raise


@router.get("/assets/{asset_id}")
async def get_asset(asset_id: str, user: dict = Depends(require_user)):
    rec = await workspace_repo.get_asset(user["id"], asset_id)
    if rec is None:
        raise _not_found("Picture")
    try:
        path = workspace_assets.resolve_asset_path(rec["storage_path"])
    except ValueError:
        raise _not_found("Picture")
    if not path.is_file():
        raise _not_found("Picture")
    return FileResponse(
        path,
        media_type=rec["asset"]["mime_type"],
        headers={
            # An upload never changes (a new picture gets a new id).
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox",
        },
    )


@router.delete("/assets/{asset_id}")
async def delete_asset(asset_id: str, user: dict = Depends(require_user)):
    """Delete an upload. Documents that use it show an empty picture until it is replaced."""
    path = await workspace_repo.delete_asset(user["id"], asset_id)
    if path is None:
        raise _not_found("Picture")
    await run_in_threadpool(workspace_assets.delete_asset_file, path)
    return {"status": "ok"}

# ---------------------------------------------------------------- AI helpers

@router.post("/ai/rewrite")
async def ai_rewrite(body: RewriteBody, user: dict = Depends(require_user)):
    text = _check_ai_text(body.text)
    if body.instruction and len(body.instruction) > MAX_AI_INSTRUCTION:
        raise HTTPException(status_code=400, detail=f"The instruction is too long (max {MAX_AI_INSTRUCTION} characters).")
    try:
        return {"text": await workspace_ai.rewrite_text(text, body.instruction)}
    except workspace_ai.AIError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)


@router.post("/ai/translate")
async def ai_translate(body: TranslateBody, user: dict = Depends(require_user)):
    text = _check_ai_text(body.text)
    try:
        return {"text": await workspace_ai.translate_text(text, body.target)}
    except workspace_ai.AIError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
