"""Files workspace: folders and files stored in PostgreSQL.

Every read and write that comes from a request is scoped to the caller's
owner_id, so another user's ids simply aren't found. The transcription job
uses the unscoped helpers at the bottom (it only ever runs on ids the owner
uploaded).
"""
import time
import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy import delete, func, select, update

from database.models import WorkspaceFileDB, WorkspaceFolderDB

PROCESSING, READY, FAILED = "processing", "ready", "failed"


class VersionConflict(Exception):
    """The content was saved from a stale version (or is being re-transcribed)."""


def new_id() -> str:
    return uuid.uuid4().hex


def folder_dict(f: WorkspaceFolderDB, file_count: int) -> Dict[str, Any]:
    return {
        "id": f.id,
        "name": f.name,
        "file_count": int(file_count or 0),
        "created_at": f.created_at,
        "updated_at": f.updated_at,
    }


def file_dict(f: WorkspaceFileDB) -> Dict[str, Any]:
    return {
        "id": f.id,
        "folder_id": f.folder_id,
        "name": f.name,
        "mime_type": f.mime_type,
        "size_bytes": f.size_bytes,
        "page_count": f.page_count,
        "status": f.status,
        "error": f.error,
        "progress": (
            {"done": f.progress_done, "total": f.progress_total} if f.status == PROCESSING else None
        ),
        "version": f.version,
        "word_count": f.word_count,
        "created_at": f.created_at,
        "updated_at": f.updated_at,
    }


class WorkspaceRepository:
    def __init__(self, session_maker=None):
        self._session_maker = session_maker

    @property
    def session_maker(self):
        if self._session_maker is None:
            from database.session import async_session_maker
            self._session_maker = async_session_maker
        return self._session_maker

    # ------------------------------------------------------------ folders

    async def list_folders(self, owner_id: str) -> List[Dict[str, Any]]:
        counts = (
            select(WorkspaceFileDB.folder_id, func.count().label("n"))
            .where(WorkspaceFileDB.owner_id == owner_id)
            .group_by(WorkspaceFileDB.folder_id)
            .subquery()
        )
        stmt = (
            select(WorkspaceFolderDB, func.coalesce(counts.c.n, 0))
            .outerjoin(counts, counts.c.folder_id == WorkspaceFolderDB.id)
            .where(WorkspaceFolderDB.owner_id == owner_id)
            .order_by(WorkspaceFolderDB.created_at.desc())
        )
        async with self.session_maker() as s:
            rows = (await s.execute(stmt)).all()
        return [folder_dict(f, n) for f, n in rows]

    async def _folder_with_count(self, s, owner_id: str, folder_id: str) -> Optional[Dict[str, Any]]:
        folder = (await s.execute(
            select(WorkspaceFolderDB).where(WorkspaceFolderDB.id == folder_id, WorkspaceFolderDB.owner_id == owner_id)
        )).scalar_one_or_none()
        if folder is None:
            return None
        n = (await s.execute(
            select(func.count()).select_from(WorkspaceFileDB).where(WorkspaceFileDB.folder_id == folder_id)
        )).scalar_one()
        return folder_dict(folder, n)

    async def get_folder(self, owner_id: str, folder_id: str) -> Optional[Dict[str, Any]]:
        async with self.session_maker() as s:
            return await self._folder_with_count(s, owner_id, folder_id)

    async def create_folder(self, owner_id: str, name: str) -> Dict[str, Any]:
        now = time.time()
        folder = WorkspaceFolderDB(id=new_id(), owner_id=owner_id, name=name, created_at=now, updated_at=now)
        async with self.session_maker() as s:
            s.add(folder)
            await s.commit()
        return folder_dict(folder, 0)

    async def rename_folder(self, owner_id: str, folder_id: str, name: str) -> Optional[Dict[str, Any]]:
        async with self.session_maker() as s:
            res = await s.execute(
                update(WorkspaceFolderDB)
                .where(WorkspaceFolderDB.id == folder_id, WorkspaceFolderDB.owner_id == owner_id)
                .values(name=name, updated_at=time.time())
            )
            await s.commit()
            if not res.rowcount:
                return None
            return await self._folder_with_count(s, owner_id, folder_id)

    async def delete_folder(self, owner_id: str, folder_id: str) -> Optional[List[str]]:
        """Delete a folder and its files. Returns the deleted files' storage paths, or None if not found."""
        async with self.session_maker() as s:
            folder = (await s.execute(
                select(WorkspaceFolderDB).where(WorkspaceFolderDB.id == folder_id, WorkspaceFolderDB.owner_id == owner_id)
            )).scalar_one_or_none()
            if folder is None:
                return None
            paths = list((await s.execute(
                select(WorkspaceFileDB.storage_path).where(WorkspaceFileDB.folder_id == folder_id)
            )).scalars())
            # Explicit, so it also works where the FK cascade isn't enforced (SQLite).
            await s.execute(delete(WorkspaceFileDB).where(WorkspaceFileDB.folder_id == folder_id))
            await s.execute(delete(WorkspaceFolderDB).where(WorkspaceFolderDB.id == folder_id))
            await s.commit()
        return paths

    async def _touch_folders(self, s, *folder_ids: str) -> None:
        ids = [f for f in folder_ids if f]
        if ids:
            await s.execute(update(WorkspaceFolderDB).where(WorkspaceFolderDB.id.in_(ids)).values(updated_at=time.time()))

    # ------------------------------------------------------------ files

    async def list_files(self, owner_id: str, folder_id: str) -> List[Dict[str, Any]]:
        async with self.session_maker() as s:
            rows = (await s.execute(
                select(WorkspaceFileDB)
                .where(WorkspaceFileDB.folder_id == folder_id, WorkspaceFileDB.owner_id == owner_id)
                .order_by(WorkspaceFileDB.created_at.desc())
            )).scalars().all()
        return [file_dict(f) for f in rows]

    async def list_all_files(self, owner_id: str) -> List[Dict[str, Any]]:
        """Every file the owner has, across all folders (newest first)."""
        async with self.session_maker() as s:
            rows = (await s.execute(
                select(WorkspaceFileDB)
                .where(WorkspaceFileDB.owner_id == owner_id)
                .order_by(WorkspaceFileDB.created_at.desc())
            )).scalars().all()
        return [file_dict(f) for f in rows]

    async def create_file(
        self,
        *,
        file_id: str,
        owner_id: str,
        folder_id: str,
        name: str,
        mime_type: str,
        size_bytes: int,
        storage_path: str,
        page_count: Optional[int],
    ) -> Dict[str, Any]:
        now = time.time()
        f = WorkspaceFileDB(
            id=file_id,
            owner_id=owner_id,
            folder_id=folder_id,
            name=name,
            mime_type=mime_type,
            size_bytes=size_bytes,
            storage_path=storage_path,
            page_count=page_count,
            status=PROCESSING,
            error=None,
            progress_done=0,
            progress_total=page_count or 0,
            version=0,
            word_count=0,
            content=None,
            created_at=now,
            updated_at=now,
        )
        async with self.session_maker() as s:
            s.add(f)
            await self._touch_folders(s, folder_id)
            await s.commit()
        return file_dict(f)

    async def _get_file_row(self, s, owner_id: str, file_id: str) -> Optional[WorkspaceFileDB]:
        return (await s.execute(
            select(WorkspaceFileDB).where(WorkspaceFileDB.id == file_id, WorkspaceFileDB.owner_id == owner_id)
        )).scalar_one_or_none()

    async def get_file(self, owner_id: str, file_id: str) -> Optional[Dict[str, Any]]:
        """The file plus internal fields (content, storage_path)."""
        async with self.session_maker() as s:
            f = await self._get_file_row(s, owner_id, file_id)
        if f is None:
            return None
        return {"file": file_dict(f), "content": f.content, "storage_path": f.storage_path}

    async def update_file(
        self, owner_id: str, file_id: str, name: Optional[str] = None, folder_id: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """Rename and/or move. Returns None if the file (or target folder) isn't the owner's."""
        async with self.session_maker() as s:
            f = await self._get_file_row(s, owner_id, file_id)
            if f is None:
                return None
            old_folder = f.folder_id
            if folder_id is not None and folder_id != f.folder_id:
                target = (await s.execute(
                    select(WorkspaceFolderDB.id).where(
                        WorkspaceFolderDB.id == folder_id, WorkspaceFolderDB.owner_id == owner_id
                    )
                )).scalar_one_or_none()
                if target is None:
                    return None
                f.folder_id = folder_id
                await self._touch_folders(s, old_folder, folder_id)
            if name is not None:
                f.name = name
            f.updated_at = time.time()
            await s.commit()
            return file_dict(f)

    async def delete_file(self, owner_id: str, file_id: str) -> Optional[str]:
        """Delete a file row. Returns its storage path, or None if not found."""
        async with self.session_maker() as s:
            f = await self._get_file_row(s, owner_id, file_id)
            if f is None:
                return None
            path = f.storage_path
            await s.execute(delete(WorkspaceFileDB).where(WorkspaceFileDB.id == file_id))
            await self._touch_folders(s, f.folder_id)
            await s.commit()
        return path

    async def restart_transcription(self, owner_id: str, file_id: str, stale_after: float) -> Optional[Dict[str, Any]]:
        """Put a file back into "processing". Returns {"file", "started"}; started is False
        when a transcription is already running (and isn't stale), so no second job is queued.
        """
        async with self.session_maker() as s:
            f = await self._get_file_row(s, owner_id, file_id)
            if f is None:
                return None
            if f.status == PROCESSING and time.time() - (f.updated_at or 0) < stale_after:
                return {"file": file_dict(f), "started": False}
            f.status = PROCESSING
            f.error = None
            f.progress_done = 0
            f.progress_total = f.page_count or 0
            f.updated_at = time.time()
            await s.commit()
            return {"file": file_dict(f), "started": True}

    async def save_content(
        self, owner_id: str, file_id: str, content: Dict[str, Any], base_version: int, word_count: int
    ) -> Optional[Dict[str, Any]]:
        """Compare-and-swap on version. None = not found; VersionConflict = stale or processing."""
        now = time.time()
        async with self.session_maker() as s:
            res = await s.execute(
                update(WorkspaceFileDB)
                .where(
                    WorkspaceFileDB.id == file_id,
                    WorkspaceFileDB.owner_id == owner_id,
                    WorkspaceFileDB.version == base_version,
                    WorkspaceFileDB.status != PROCESSING,
                )
                .values(
                    content=content,
                    version=WorkspaceFileDB.version + 1,
                    word_count=word_count,
                    # Content written by hand makes a failed transcription usable.
                    status=READY,
                    error=None,
                    updated_at=now,
                )
            )
            await s.commit()
            if res.rowcount:
                return {"version": base_version + 1, "updated_at": now, "word_count": word_count}
            f = await self._get_file_row(s, owner_id, file_id)
        if f is None:
            return None
        if f.status == PROCESSING:
            raise VersionConflict("This file is being transcribed; wait for it to finish, then reload it.")
        raise VersionConflict(
            f"This file was changed elsewhere (you have version {base_version}, the latest is {f.version}). "
            "Reload it to get the latest version."
        )

    # ------------------------------------------------------------ transcription job (unscoped)

    async def get_file_for_job(self, file_id: str) -> Optional[Dict[str, Any]]:
        async with self.session_maker() as s:
            f = await s.get(WorkspaceFileDB, file_id)
        if f is None:
            return None
        return {
            "id": f.id, "status": f.status, "mime_type": f.mime_type,
            "storage_path": f.storage_path, "page_count": f.page_count,
        }

    async def set_progress(self, file_id: str, done: int, total: int) -> bool:
        """False when the file is gone or no longer processing (the job should stop)."""
        async with self.session_maker() as s:
            res = await s.execute(
                update(WorkspaceFileDB)
                .where(WorkspaceFileDB.id == file_id, WorkspaceFileDB.status == PROCESSING)
                .values(progress_done=done, progress_total=total, page_count=total, updated_at=time.time())
            )
            await s.commit()
        return bool(res.rowcount)

    async def finish_transcription(self, file_id: str, content: Dict[str, Any], word_count: int) -> bool:
        pages = len(content.get("pages") or [])
        async with self.session_maker() as s:
            res = await s.execute(
                update(WorkspaceFileDB)
                .where(WorkspaceFileDB.id == file_id, WorkspaceFileDB.status == PROCESSING)
                .values(
                    status=READY, error=None, content=content, version=1, word_count=word_count,
                    page_count=pages, progress_done=pages, progress_total=pages, updated_at=time.time(),
                )
            )
            await s.commit()
        return bool(res.rowcount)

    async def fail_transcription(self, file_id: str, error: str) -> None:
        """Mark failed. Content from an earlier transcription/edit is kept."""
        async with self.session_maker() as s:
            await s.execute(
                update(WorkspaceFileDB)
                .where(WorkspaceFileDB.id == file_id, WorkspaceFileDB.status == PROCESSING)
                .values(status=FAILED, error=error[:500], updated_at=time.time())
            )
            await s.commit()

    async def fail_interrupted(self) -> int:
        """At startup: no job survives a restart, so nothing can still be processing."""
        async with self.session_maker() as s:
            res = await s.execute(
                update(WorkspaceFileDB)
                .where(WorkspaceFileDB.status == PROCESSING)
                .values(status=FAILED, error="Transcription was interrupted by a server restart. Run it again.",
                        updated_at=time.time())
            )
            await s.commit()
        return res.rowcount or 0


workspace_repo = WorkspaceRepository()
