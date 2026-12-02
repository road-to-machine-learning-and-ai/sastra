"""Code Lab: learners' code projects (saved to their account), coding exercises for lessons, and
help with code that went wrong.

Code runs in the learner's browser (Python through Pyodide, JavaScript in a worker, HTML/CSS in a
sandboxed preview); the server only keeps text. An exercise is written once per lesson and language,
then kept (learning_exercises), like the lessons themselves.
"""
import ast
import hashlib
import json
import re
import secrets
import time
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import func, select

from database.models import CodeProjectDB, LearningExerciseDB
from services import learning

MAX_FILES = 30
MAX_FILE_CHARS = 100_000
MAX_PROJECT_CHARS = 300_000
MAX_PROJECTS = 200
EXTENSIONS = (".py", ".js", ".html", ".css", ".json", ".txt", ".md", ".csv")
# Flat file names (no folders): letters, digits, "-", "_" and ".", with a known extension.
_NAME = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.-]{0,59}$")
# Bump when the exercise prompt changes enough that kept exercises should be written again.
EXERCISE_VERSION = "1"
EXERCISE_LANGUAGES = ("python", "javascript")
MAX_HELP_CODE = 24_000
MAX_HELP_OUTPUT = 6_000


class ProjectError(ValueError):
    """A project the store won't keep (bad file names, too big, too many projects)."""


def new_id() -> str:
    return secrets.token_hex(16)


def check_files(files: List[Dict[str, str]]) -> List[Dict[str, str]]:
    """The files as they will be kept, or ProjectError saying what's wrong."""
    if len(files) > MAX_FILES:
        raise ProjectError(f"A project can have at most {MAX_FILES} files.")
    seen, out, total = set(), [], 0
    for f in files:
        path, content = f["path"].strip(), f.get("content") or ""
        if not _NAME.match(path) or ".." in path or not path.lower().endswith(EXTENSIONS):
            raise ProjectError(f"“{path}” isn't a file name the Code Lab can keep ({', '.join(EXTENSIONS)}).")
        if path.lower() in seen:
            raise ProjectError(f"There are two files called “{path}”.")
        if len(content) > MAX_FILE_CHARS:
            raise ProjectError(f"“{path}” is too long.")
        seen.add(path.lower())
        total += len(content)
        out.append({"path": path, "content": content})
    if total > MAX_PROJECT_CHARS:
        raise ProjectError("This project is too big to save.")
    return out


def project_dict(p: CodeProjectDB) -> Dict[str, Any]:
    return {
        "id": p.id, "title": p.title, "files": p.files or [], "major": p.major, "topic": p.topic,
        "exercise": p.exercise, "created_at": p.created_at, "updated_at": p.updated_at,
    }


def summary_dict(p: CodeProjectDB) -> Dict[str, Any]:
    return {
        "id": p.id, "title": p.title, "major": p.major, "topic": p.topic, "has_exercise": p.exercise is not None,
        "files": len(p.files or []), "updated_at": p.updated_at,
    }


class _Store:
    def __init__(self, session_maker=None):
        self._session_maker = session_maker

    @property
    def session_maker(self):
        if self._session_maker is None:
            from database.session import async_session_maker

            self._session_maker = async_session_maker
        return self._session_maker


class CodeProjectStore(_Store):
    async def list(self, owner_id: str, major: Optional[str] = None, topic: Optional[str] = None) -> List[Dict[str, Any]]:
        q = select(CodeProjectDB).where(CodeProjectDB.owner_id == owner_id)
        if major:
            q = q.where(CodeProjectDB.major == major)
        if topic:
            q = q.where(CodeProjectDB.topic == topic)
        async with self.session_maker() as s:
            rows = (await s.execute(q.order_by(CodeProjectDB.updated_at.desc()))).scalars().all()
            return [summary_dict(p) for p in rows]

    async def get(self, owner_id: str, project_id: str) -> Optional[Dict[str, Any]]:
        async with self.session_maker() as s:
            p = await s.get(CodeProjectDB, project_id)
            return project_dict(p) if p and p.owner_id == owner_id else None

    async def create(self, owner_id: str, title: str, files: List[Dict[str, str]], major: Optional[str] = None,
                     topic: Optional[str] = None, exercise: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        files = check_files(files)
        async with self.session_maker() as s:
            count = await s.scalar(select(func.count()).select_from(CodeProjectDB).where(CodeProjectDB.owner_id == owner_id))
            if (count or 0) >= MAX_PROJECTS:
                raise ProjectError(f"You can keep up to {MAX_PROJECTS} projects. Delete one to make room.")
            now = time.time()
            p = CodeProjectDB(id=new_id(), owner_id=owner_id, title=title.strip()[:200] or "Untitled", files=files,
                              major=major, topic=topic, exercise=exercise, created_at=now, updated_at=now)
            s.add(p)
            await s.commit()
            return project_dict(p)

    async def update(self, owner_id: str, project_id: str, title: Optional[str] = None,
                     files: Optional[List[Dict[str, str]]] = None) -> Optional[Dict[str, Any]]:
        if files is not None:
            files = check_files(files)
        async with self.session_maker() as s:
            p = await s.get(CodeProjectDB, project_id)
            if not p or p.owner_id != owner_id:
                return None
            if title is not None and title.strip():
                p.title = title.strip()[:200]
            if files is not None:
                p.files = files
            p.updated_at = time.time()
            await s.commit()
            return project_dict(p)

    async def delete(self, owner_id: str, project_id: str) -> bool:
        async with self.session_maker() as s:
            p = await s.get(CodeProjectDB, project_id)
            if not p or p.owner_id != owner_id:
                return False
            await s.delete(p)
            await s.commit()
            return True


code_projects = CodeProjectStore()


# ───────── Exercises ─────────

def has_code_practice(major_id: str) -> bool:
    info = learning.major_info(major_id) or {}
    return info.get("practice") == "code"


def exercise_prompt(major_id: str, topic: learning.Topic, language: str) -> str:
    major = learning.major_info(major_id) or {"en": major_id}
    lang_name = learning.LANGUAGES.get(language, "English")
    where = " › ".join(n["en"] for n in topic.path)
    return "\n".join([
        f"Write one short coding exercise for the self-study lesson «{topic.node['en']}» of the {major['en']} roadmap.",
        f"Where it sits in the roadmap: {where}.",
        "The learner is a beginner-to-intermediate student in Cambodia. They solve it in the Code Lab, an editor in "
        "their browser that runs Python 3 (Pyodide: the standard library, numpy and pandas) or plain JavaScript (no "
        "npm packages, no web page, console.log for output).",
        "",
        "If this lesson can't be practised with a small program like that (e.g. it is about history, careers, "
        "hardware, a cloud service, a mobile framework or a tool that has to be installed), reply with exactly "
        '{"exercise": null}.',
        "",
        "Otherwise reply with only a JSON object, no Markdown fences:",
        '{"exercise": {"language": "python" or "javascript", "title": "...", "task": "...", "starter": "...", '
        '"solution": "...", "tests": "...", "hint": "..."}}',
        "- language: javascript if the lesson is about JavaScript, TypeScript, Node.js or the web; otherwise python.",
        "- title: a short title for the exercise.",
        f"- task: the task in Markdown, written in {lang_name}: what to write, the function's name and parameters, "
        "and one or two examples of input and the expected result. Make it small: 5 to 20 lines of code.",
        "- starter: the function's signature, with a comment where the learner's code goes; nothing solved.",
        "- solution: a correct, simple solution.",
        "- tests: 3 to 6 checks of the learner's function, covering normal and edge cases.",
        '  In Python: plain assert statements with a message, e.g. assert add(2, 3) == 5, "add(2, 3) should return 5".',
        '  In JavaScript: calls to check(condition, message), e.g. check(add(2, 3) === 5, "add(2, 3) should return 5"). '
        "check is provided: don't define it.",
        "  The solution must pass every check and the starter must not. No input(), files, network, randomness or "
        "printing in the checks, and nothing that takes more than a second.",
        f"- hint: one hint in {lang_name} that helps without giving the answer away.",
        f"Keep code, names and the checks' messages in English; write the task and the hint in {lang_name} "
        "(keep technical terms in English).",
    ])


def parse_exercise(text: str) -> Optional[Dict[str, str]]:
    """The exercise from the model's reply, None when the lesson has none, or ValueError when the reply is unusable."""
    found = re.search(r"\{.*\}", text, re.S)
    if not found:
        raise ValueError("no JSON in the reply")
    data = json.loads(found.group(0))
    ex = data.get("exercise") if isinstance(data, dict) else None
    if ex is None:
        return None
    if not isinstance(ex, dict) or ex.get("language") not in EXERCISE_LANGUAGES:
        raise ValueError("not an exercise")
    out = {}
    for key, limit in (("title", 200), ("task", 8000), ("starter", 20000), ("solution", 20000), ("tests", 20000), ("hint", 2000)):
        value = ex.get(key, "")
        if not isinstance(value, str) or (key != "hint" and not value.strip()) or len(value) > limit:
            raise ValueError(f"bad {key}")
        out[key] = value.strip("\n")
    out["language"] = ex["language"]
    if out["language"] == "python":
        for key in ("starter", "solution", "tests"):
            try:
                ast.parse(out[key])
            except SyntaxError as e:
                raise ValueError(f"{key} isn't valid Python: {e}") from e
        if "assert" not in out["tests"]:
            raise ValueError("no checks")
    elif "check(" not in out["tests"]:
        raise ValueError("no checks")
    return out


def _exercise_key(major_id: str, topic_id: str, language: str) -> str:
    return hashlib.sha256(f"{major_id}|{topic_id}|{language}|{EXERCISE_VERSION}".encode("utf-8")).hexdigest()[:64]


class ExerciseStore(_Store):
    async def get(self, major_id: str, topic_id: str, language: str) -> Tuple[bool, Optional[Dict[str, Any]]]:
        """(kept?, exercise): an exercise can be kept as None, meaning the lesson has nothing to practise in code."""
        async with self.session_maker() as s:
            row = await s.get(LearningExerciseDB, _exercise_key(major_id, topic_id, language))
            return (True, row.content) if row else (False, None)

    async def save(self, major_id: str, topic_id: str, language: str, content: Optional[Dict[str, Any]], model: str = "") -> None:
        key = _exercise_key(major_id, topic_id, language)
        async with self.session_maker() as s:
            row = await s.get(LearningExerciseDB, key)
            if row is None:
                s.add(LearningExerciseDB(id=key, major=major_id, topic=topic_id, language=language, content=content,
                                         model=model[:128], created_at=time.time()))
            else:
                row.content, row.model, row.created_at = content, model[:128], time.time()
            await s.commit()


exercise_store = ExerciseStore()


# ───────── Help with code ─────────

def _fence(path: str) -> str:
    return {"py": "python", "js": "javascript", "html": "html", "css": "css", "json": "json"}.get(path.rsplit(".", 1)[-1].lower(), "")


def help_prompt(files: List[Dict[str, str]], active: str, output: str, question: str,
                exercise: Optional[Dict[str, Any]] = None) -> str:
    """What the tutor is asked when a learner wants help with their code."""
    lines = [
        "A learner is writing code in the Code Lab, an editor that runs their code in the browser (Python 3 through "
        "Pyodide, plain JavaScript in a worker, or HTML/CSS/JavaScript in a preview).",
    ]
    if exercise:
        lines += [
            "They are working on this exercise:",
            exercise.get("task", ""),
            "Help them find and fix the problem themselves: say what is wrong and on which line, and give a hint or a "
            "small example of the idea. Don't write the whole solution unless they ask for it.",
        ]
    else:
        lines.append(
            "Explain what went wrong in simple words, say on which line, and show the fix (only the lines that "
            "change, unless the program is short)."
        )
    lines.append("Answer at a beginner's level, with short paragraphs and code blocks.")
    lines += ["", "THEIR FILES:"]
    budget = MAX_HELP_CODE
    for f in sorted(files, key=lambda f: f["path"] != active):  # the open file first
        body = f["content"][:budget]
        budget -= len(body)
        lines += [f"--- {f['path']}" + (" (open in the editor)" if f["path"] == active else ""), f"```{_fence(f['path'])}", body, "```"]
        if budget <= 0:
            lines.append("(more files left out)")
            break
    if output.strip():
        lines += ["", f"WHAT HAPPENED WHEN THEY RAN {active}:", "```", output[-MAX_HELP_OUTPUT:], "```"]
    lines += ["", "THEIR QUESTION: " + (question.strip() or "Why doesn't this work, and how do I fix it?")]
    return "\n".join(lines)
