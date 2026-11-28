"""Document ingestion + management routes for RAG.

Ingestion runs embedding in a threadpool (CPU-bound) so it doesn't block the
event loop. File uploads are size-limited; URL ingestion fetches over httpx.
"""
import logging
from typing import Optional
from pathlib import Path
from pydantic import BaseModel, Field

from fastapi import APIRouter, UploadFile, File, HTTPException, Form, Depends
from fastapi.background import BackgroundTasks
from fastapi.concurrency import run_in_threadpool

from models.schemas import DocumentList, IngestTextRequest, IngestUrlRequest
from services import rag_service
from services.rag_store import rag_store
from services.rag_store import DocumentMetadata
from config import settings
from routes.auth import require_user
from services.request_context import can_access_document
from services.request_context import current_user
from services.url_guard import BlockedURLError

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/documents", tags=["documents"])


def _meta_to_dict(m: DocumentMetadata) -> dict:
    return m.to_dict()


def _owned(metadata: Optional[dict], user: dict) -> dict:
    """Stamp the uploader as owner; client-supplied owner fields are overwritten."""
    return {**(metadata or {}), "owner_id": user["id"]}


def _get_visible(doc_id: str, user: dict) -> DocumentMetadata:
    meta = rag_store.get(doc_id)
    # 404 (not 403) for other users' documents, so ids can't be probed.
    if not meta or not can_access_document(user, meta.metadata):
        raise HTTPException(status_code=404, detail="Document not found")
    return meta


def _get_owned_generated(doc_id: str, user: dict) -> dict:
    from services.doc_generator import doc_generator

    meta = doc_generator.get_document(doc_id)
    if not meta or (meta.get("owner_id") != user["id"] and not (user.get("role") == "admin" and not meta.get("owner_id"))):
        raise HTTPException(status_code=404, detail="Generated document not found")
    return meta


@router.get("", response_model=DocumentList)
async def list_documents(user: dict = Depends(require_user)):
    docs = [_meta_to_dict(d) for d in rag_store.list() if can_access_document(user, d.metadata)]
    return {"documents": docs}


@router.get("/{doc_id}")
async def get_document(doc_id: str, user: dict = Depends(require_user)):
    meta = _get_visible(doc_id, user)
    return {"meta": _meta_to_dict(meta), "chunks": rag_store.chunks(doc_id)}


@router.delete("/{doc_id}")
async def delete_document(doc_id: str, user: dict = Depends(require_user)):
    _get_visible(doc_id, user)
    if not rag_store.delete(doc_id):
        raise HTTPException(status_code=404, detail="Document not found")
    return {"message": "Document deleted", "document_id": doc_id}


@router.post("/text")
async def ingest_text(payload: IngestTextRequest, user: dict = Depends(require_user)):
    try:
        meta = await _run_in_thread(
            rag_service.ingest_text, payload.name, payload.text, "text", _owned(payload.metadata, user)
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.exception("text ingest failed")
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {e}")
    return _meta_to_dict(DocumentMetadata(**meta))


@router.post("/url")
async def ingest_url(payload: IngestUrlRequest, user: dict = Depends(require_user)):
    try:
        meta = await _run_in_thread(
            rag_service.ingest_url, str(payload.url), payload.name, _owned(payload.metadata, user)
        )
    except BlockedURLError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.exception("url ingest failed")
        raise HTTPException(status_code=502, detail=f"Could not ingest URL: {e}")
    return _meta_to_dict(DocumentMetadata(**meta))


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    name: str = Form(None),
    user: dict = Depends(require_user),
):
    import io
    from fastapi.concurrency import run_in_threadpool

    raw = await file.read()
    if len(raw) > settings.max_document_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File too large ({len(raw)//1024//1024}MB > {settings.max_document_mb}MB).",
        )
    doc_name = name or file.filename or "uploaded_document"
    content_type = file.content_type or ""
    try:
        if "pdf" in content_type or doc_name.lower().endswith(".pdf"):
            meta = await run_in_threadpool(rag_service.ingest_pdf, doc_name, raw, _owned({}, user))
        else:
            text = raw.decode("utf-8", errors="ignore")
            meta = await run_in_threadpool(rag_service.ingest_text, doc_name, text, "text", _owned({}, user))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.exception("upload ingest failed")
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {e}")
    return _meta_to_dict(DocumentMetadata(**meta))


class GenerateDocRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    format: str = Field("pdf", description="pdf, docx, md, csv")
    content: str = Field(..., min_length=1)
    subtitle: Optional[str] = None


class GenerateFromPromptRequest(BaseModel):
    prompt: str = Field(..., min_length=10, max_length=2000)
    format: str = Field("pdf")
    response_language: str = Field("auto")


class RenameGeneratedRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)


@router.get("/generated/list")
async def list_generated_documents(user: dict = Depends(require_user)):
    from services.doc_generator import doc_generator

    return {"documents": doc_generator.list_documents(user["id"], include_unowned=user.get("role") == "admin")}


@router.post("/generate-from-prompt")
async def generate_document_from_prompt(payload: GenerateFromPromptRequest, user: dict = Depends(require_user)):
    from services.document_creation import create_from_prompt

    current_user.set(user)
    try:
        return await create_from_prompt(payload.prompt, format=payload.format, response_language=payload.response_language)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.patch("/generated/{doc_id}")
async def rename_generated_document(doc_id: str, payload: RenameGeneratedRequest, user: dict = Depends(require_user)):
    from services.doc_generator import doc_generator

    _get_owned_generated(doc_id, user)
    if not payload.title.strip():
        raise HTTPException(status_code=400, detail="The title cannot be empty.")
    return doc_generator.rename_document(doc_id, payload.title.strip())


@router.delete("/generated/{doc_id}")
async def delete_generated_document(doc_id: str, user: dict = Depends(require_user)):
    from services.doc_generator import doc_generator

    _get_owned_generated(doc_id, user)
    await run_in_threadpool(doc_generator.delete_document, doc_id)
    return {"status": "ok"}


class CopyToFolderRequest(BaseModel):
    folder_id: str = Field(..., max_length=64)


@router.post("/generated/{doc_id}/copy-to-folder")
async def copy_generated_to_folder(doc_id: str, payload: CopyToFolderRequest, user: dict = Depends(require_user)):
    """Copy a generated document into a Files workspace folder as a real file.

    Generated documents live in their own store; this materialises a copy inside
    a workspace folder so it can be dragged/organised with the other files.
    """
    from services.doc_generator import doc_generator
    from services.workspace_store import workspace_repo, new_id
    from services.workspace_files import (
        storage_path_for,
        write_original,
        delete_stored,
    )

    meta = _get_owned_generated(doc_id, user)
    owner = user["id"]
    if await workspace_repo.get_folder(owner, payload.folder_id) is None:
        raise HTTPException(status_code=404, detail="Folder not found")

    src = await run_in_threadpool(doc_generator.get_document_path, doc_id)
    if not src:
        raise HTTPException(status_code=404, detail="Generated document file is missing")
    data = await run_in_threadpool(src.read_bytes)
    if not data:
        raise HTTPException(status_code=400, detail="The generated document is empty.")

    fmt = (meta.get("format") or "pdf").lower()
    mime = {"pdf": "application/pdf", "docx": "application/msword"}.get(fmt, "text/markdown")
    ext = {"pdf": "pdf", "docx": "docx"}.get(fmt, "md")
    name = meta.get("title") or "document"
    filename = f"{name}.{ext}"

    file_id = new_id()
    storage_path = storage_path_for(owner, file_id, mime)
    await run_in_threadpool(write_original, storage_path, data)
    try:
        record = await workspace_repo.create_file(
            file_id=file_id,
            owner_id=owner,
            folder_id=payload.folder_id,
            name=filename,
            mime_type=mime,
            size_bytes=len(data),
            storage_path=storage_path,
            page_count=None,
        )
    except Exception:
        await run_in_threadpool(delete_stored, storage_path)
        raise
    return record


@router.post("/generated/{doc_id}/edit")
async def edit_generated_document(doc_id: str, background_tasks: BackgroundTasks, user: dict = Depends(require_user)):
    from services.doc_generator import doc_generator
    from services.generated_editor import editable_pdf_bytes
    from services.workspace_files import UploadRejected, inspect_upload, storage_path_for, write_original, delete_stored
    from services.workspace_store import new_id, workspace_repo
    from services import workspace_ai

    meta = _get_owned_generated(doc_id, user)
    existing_id = meta.get("editor_file_id")
    if existing_id and await workspace_repo.get_file(user["id"], existing_id):
        return {"file_id": existing_id}
    source = doc_generator.get_document_path(doc_id)
    if not source:
        raise HTTPException(status_code=404, detail="Document file missing on disk")
    try:
        data = await run_in_threadpool(editable_pdf_bytes, source, meta["format"], meta["title"])
        if len(data) > settings.max_document_bytes:
            raise HTTPException(status_code=413, detail="This document is too large for the editor.")
        info = await run_in_threadpool(inspect_upload, data)
    except UploadRejected as error:
        raise HTTPException(status_code=error.status_code, detail=error.detail) from error
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    folders = await workspace_repo.list_folders(user["id"])
    folder = next((item for item in folders if item["name"] == "Generated drafts"), None)
    if folder is None:
        folder = await workspace_repo.create_folder(user["id"], "Generated drafts")
    file_id = new_id()
    storage_path = storage_path_for(user["id"], file_id, "application/pdf")
    await run_in_threadpool(write_original, storage_path, data)
    try:
        await workspace_repo.create_file(
            file_id=file_id, owner_id=user["id"], folder_id=folder["id"],
            name=f"{meta['title'][:190]}.pdf", mime_type="application/pdf",
            size_bytes=len(data), storage_path=storage_path, page_count=info.page_count,
        )
    except Exception:
        await run_in_threadpool(delete_stored, storage_path)
        raise
    doc_generator.set_editor_file(doc_id, file_id)
    background_tasks.add_task(workspace_ai.run_transcription, file_id)
    return {"file_id": file_id}


@router.post("/generate")
async def generate_document_endpoint(payload: GenerateDocRequest, user: dict = Depends(require_user)):
    """Generate a document (PDF, Word, Markdown, CSV) directly via REST API."""
    from services.doc_generator import doc_generator
    current_user.set(user)

    fmt = payload.format.lower().strip()
    try:
        if fmt == "pdf":
            meta = doc_generator.generate_pdf(
                title=payload.title,
                content=payload.content,
                subtitle=payload.subtitle,
            )
        elif fmt in ("docx", "doc", "word"):
            meta = doc_generator.generate_docx(
                title=payload.title,
                content=payload.content,
            )
        elif fmt in ("csv", "excel"):
            meta = doc_generator.generate_csv(
                title=payload.title,
                content=payload.content,
            )
        else:
            meta = doc_generator.generate_markdown(
                title=payload.title,
                content=payload.content,
            )
        return meta
    except Exception as e:
        logger.exception("Document generation failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to generate document: {e}")


@router.get("/generated/{doc_id}")
async def download_generated_document(doc_id: str, user: dict = Depends(require_user)):
    """Download a generated document file."""
    from fastapi.responses import FileResponse
    from services.doc_generator import doc_generator

    meta = _get_owned_generated(doc_id, user)

    file_path = doc_generator.get_document_path(doc_id)
    if not file_path or not file_path.exists():
        raise HTTPException(status_code=404, detail="Document file missing on disk")

    filename = meta.get("filename", f"{doc_id}.{meta.get('format', 'bin')}")
    media_types = {
        "pdf": "application/pdf",
        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "md": "text/markdown; charset=utf-8",
        "csv": "text/csv; charset=utf-8",
    }
    media_type = media_types.get(meta.get("format", ""), "application/octet-stream")

    return FileResponse(
        path=str(file_path),
        filename=filename,
        media_type=media_type,
    )


@router.get("/generated/{doc_id}/meta")
async def get_generated_document_meta(doc_id: str, user: dict = Depends(require_user)):
    """Get metadata for a generated document."""
    from services.doc_generator import doc_generator

    meta = _get_owned_generated(doc_id, user)
    return meta


async def _run_in_thread(fn, *args):
    from fastapi.concurrency import run_in_threadpool
    return await run_in_threadpool(fn, *args)
