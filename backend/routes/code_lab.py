"""Code Lab: a learner's code projects, coding exercises for lessons, and help with code.

    GET    /api/code/projects?major=&topic=  -> the learner's projects (newest first, without their files)
    POST   /api/code/projects                -> a new project
    GET    /api/code/projects/{id}           -> a project with its files
    PUT    /api/code/projects/{id}           -> rename it or save its files
    DELETE /api/code/projects/{id}
    POST   /api/code/exercise                -> {"exercise": {...} | null} for a lesson (written once, then kept)
    POST   /api/code/help                    -> SSE: the tutor's help with the learner's code

Code runs in the browser; the server only keeps text. Every project belongs to one user.
"""
import asyncio
import logging
from typing import Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Path
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from config import settings
from prompts.khmer_linguistics import sanitize_unwanted_thai
from routes.auth import require_user
from routes.learning import Turn, _event, _ID, _provider
from services import code_lab, learning
from services.request_context import current_user

logger = logging.getLogger("cambo.routes.code_lab")
router = APIRouter(prefix="/api/code", tags=["code-lab"])

Language = Literal["km", "en", "fr", "zh"]
_PROJECT_ID = r"^[a-f0-9]{32}$"
_writing: Dict[str, asyncio.Lock] = {}


class FileIn(BaseModel):
    path: str = Field(..., min_length=1, max_length=60)
    content: str = Field("", max_length=code_lab.MAX_FILE_CHARS)


class ExerciseIn(BaseModel):
    language: Literal["python", "javascript"]
    title: str = Field(..., max_length=200)
    task: str = Field(..., max_length=8000)
    starter: str = Field(..., max_length=20000)
    solution: str = Field(..., max_length=20000)
    tests: str = Field(..., max_length=20000)
    hint: str = Field("", max_length=2000)


class ProjectCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    files: List[FileIn] = Field(..., max_length=code_lab.MAX_FILES)
    major: Optional[str] = Field(None, pattern=_ID)
    topic: Optional[str] = Field(None, pattern=_ID)
    exercise: Optional[ExerciseIn] = None


class ProjectUpdate(BaseModel):
    title: Optional[str] = Field(None, max_length=200)
    files: Optional[List[FileIn]] = Field(None, max_length=code_lab.MAX_FILES)


class ExerciseRequest(BaseModel):
    major: str = Field(..., pattern=_ID)
    topic: str = Field(..., pattern=_ID)
    language: Language = "km"


class HelpRequest(BaseModel):
    files: List[FileIn] = Field(..., max_length=code_lab.MAX_FILES)
    active: str = Field("", max_length=60)
    output: str = Field("", max_length=8000)
    question: str = Field("", max_length=2000)
    history: List[Turn] = Field(default_factory=list, max_length=12)
    project: Optional[str] = Field(None, pattern=_PROJECT_ID)
    language: Language = "km"


def _files(files: List[FileIn]) -> List[dict]:
    return [f.model_dump() for f in files]


@router.get("/projects")
async def list_projects(major: Optional[str] = None, topic: Optional[str] = None, user: dict = Depends(require_user)):
    return await code_lab.code_projects.list(user["id"], major=major, topic=topic)


@router.post("/projects", status_code=201)
async def create_project(req: ProjectCreate, user: dict = Depends(require_user)):
    try:
        return await code_lab.code_projects.create(
            user["id"], req.title, _files(req.files), major=req.major, topic=req.topic,
            exercise=req.exercise.model_dump() if req.exercise else None,
        )
    except code_lab.ProjectError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/projects/{project_id}")
async def get_project(project_id: str = Path(..., pattern=_PROJECT_ID), user: dict = Depends(require_user)):
    project = await code_lab.code_projects.get(user["id"], project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


@router.put("/projects/{project_id}")
async def update_project(req: ProjectUpdate, project_id: str = Path(..., pattern=_PROJECT_ID), user: dict = Depends(require_user)):
    try:
        project = await code_lab.code_projects.update(
            user["id"], project_id, title=req.title, files=_files(req.files) if req.files is not None else None
        )
    except code_lab.ProjectError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


@router.delete("/projects/{project_id}", status_code=204)
async def delete_project(project_id: str = Path(..., pattern=_PROJECT_ID), user: dict = Depends(require_user)):
    if not await code_lab.code_projects.delete(user["id"], project_id):
        raise HTTPException(status_code=404, detail="Project not found")


async def _write_exercise(req: ExerciseRequest, topic: learning.Topic) -> Optional[dict]:
    parts: List[str] = []
    async for chunk in _provider().ask_stream(
        message=code_lab.exercise_prompt(req.major, topic, req.language), mode="learn", response_language=req.language
    ):
        parts.append(chunk)
    return code_lab.parse_exercise(sanitize_unwanted_thai("".join(parts)))


@router.post("/exercise")
async def exercise(req: ExerciseRequest, user: dict = Depends(require_user)):
    topic = learning.find_topic(req.major, req.topic) if learning.roadmap(req.major) else None
    if topic is None or not topic.is_lesson or not code_lab.has_code_practice(req.major):
        raise HTTPException(status_code=404, detail="This lesson has no coding practice")
    current_user.set(user)
    kept, content = await code_lab.exercise_store.get(req.major, req.topic, req.language)
    if kept:
        return {"exercise": content}
    async with _writing.setdefault(f"{req.major}|{req.topic}|{req.language}", asyncio.Lock()):
        kept, content = await code_lab.exercise_store.get(req.major, req.topic, req.language)
        if kept:
            return {"exercise": content}
        try:
            content = await _write_exercise(req, topic)
        except Exception as e:  # an unusable reply is not kept: the next request tries again
            logger.warning("Exercise %s/%s failed: %s", req.major, req.topic, e)
            raise HTTPException(status_code=502, detail="The exercise couldn't be written right now. Please try again.")
        await code_lab.exercise_store.save(req.major, req.topic, req.language, content, settings.gemini_model)
        return {"exercise": content}


@router.post("/help")
async def help_with_code(req: HelpRequest, user: dict = Depends(require_user)):
    exercise_task = None
    if req.project:
        project = await code_lab.code_projects.get(user["id"], req.project)
        exercise_task = project["exercise"] if project else None
    message = code_lab.help_prompt(_files(req.files), req.active, req.output, req.question, exercise_task)

    async def stream():
        current_user.set(user)
        try:
            async for chunk in _provider().ask_stream(
                message=message,
                history=[t.model_dump() for t in req.history],
                mode="learn",
                response_language=req.language,
            ):
                yield _event({"content": sanitize_unwanted_thai(chunk)})
            yield _event({"done": True})
        except Exception as e:
            logger.warning("Code help failed: %s", e)
            yield _event({"error": "The answer couldn't be written right now. Please try again in a moment."})

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
