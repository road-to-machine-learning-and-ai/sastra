"""Code Lab: learners' projects (saved per account), lesson exercises written once and kept, help with code."""
import asyncio
import json

import pytest
from fastapi.testclient import TestClient

import app as app_module
from routes import code_lab as code_routes
from services import auth_service, code_lab

API = "/api/code"

EXERCISE = {
    "language": "python",
    "title": "Sum of a list",
    "task": "Write `total(numbers)` that returns the sum of a list.",
    "starter": "def total(numbers):\n    # your code here\n    pass",
    "solution": "def total(numbers):\n    return sum(numbers)",
    "tests": 'assert total([1, 2, 3]) == 6, "total([1, 2, 3]) should be 6"\nassert total([]) == 0, "an empty list adds up to 0"',
    "hint": "Start from 0 and add each number.",
}


class FakeTutor:
    """Stands in for the model: records each request and streams a canned reply."""

    def __init__(self, reply="An explanation with the fix."):
        self.calls = []
        self.reply = reply

    async def ask_stream(self, **kwargs):
        self.calls.append(kwargs)
        for i in range(0, len(self.reply), 40):
            yield self.reply[i:i + 40]


@pytest.fixture
def client(monkeypatch, db, quiet_telemetry):
    monkeypatch.setattr(auth_service, "JWT_SECRET", "test-secret")
    monkeypatch.setattr(app_module.limiter, "enabled", False)
    tutor = FakeTutor()
    monkeypatch.setattr(code_routes, "_provider", lambda: tutor)
    c = TestClient(app_module.app)
    c.tutor = tutor
    return c


def _headers(email="coder@example.com"):
    user = asyncio.run(auth_service.user_repo.create_user(email, "Coder", "password123"))
    token = auth_service.create_access_token({"sub": user["id"], "email": user["email"], "role": "member"})
    return {"Authorization": f"Bearer {token}"}


def _events(response):
    return [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]


def test_projects_are_saved_to_the_account_and_private(client):
    me, other = _headers(), _headers("other@example.com")
    assert client.get(f"{API}/projects").status_code == 401

    made = client.post(f"{API}/projects", headers=me, json={
        "title": "Hash tables", "major": "computer-science", "topic": "hash-tables",
        "files": [{"path": "main.py", "content": "print('hi')"}],
    })
    assert made.status_code == 201
    project = made.json()
    assert project["files"] == [{"path": "main.py", "content": "print('hi')"}] and project["exercise"] is None

    listed = client.get(f"{API}/projects", headers=me, params={"topic": "hash-tables"}).json()
    assert [p["id"] for p in listed] == [project["id"]] and "content" not in json.dumps(listed)
    assert client.get(f"{API}/projects", headers=me, params={"topic": "stacks"}).json() == []

    saved = client.put(f"{API}/projects/{project['id']}", headers=me, json={
        "files": [{"path": "main.py", "content": "print('bye')"}, {"path": "util.py", "content": ""}],
    }).json()
    assert [f["path"] for f in saved["files"]] == ["main.py", "util.py"] and saved["title"] == "Hash tables"
    assert saved["updated_at"] >= project["updated_at"]

    # Nobody else can see, change or delete it.
    assert client.get(f"{API}/projects", headers=other).json() == []
    assert client.get(f"{API}/projects/{project['id']}", headers=other).status_code == 404
    assert client.put(f"{API}/projects/{project['id']}", headers=other, json={"title": "Mine"}).status_code == 404
    assert client.delete(f"{API}/projects/{project['id']}", headers=other).status_code == 404

    assert client.delete(f"{API}/projects/{project['id']}", headers=me).status_code == 204
    assert client.get(f"{API}/projects/{project['id']}", headers=me).status_code == 404


@pytest.mark.parametrize("files, why", [
    ([{"path": "../main.py", "content": ""}], "file name"),
    ([{"path": "src/main.py", "content": ""}], "file name"),
    ([{"path": "run.exe", "content": ""}], "file name"),
    ([{"path": "main.py", "content": ""}, {"path": "MAIN.py", "content": ""}], "two files"),
    ([{"path": f"f{i}.py", "content": ""} for i in range(31)], None),  # refused by the request model
])
def test_only_small_projects_with_plain_file_names_are_kept(client, files, why):
    r = client.post(f"{API}/projects", headers=_headers(), json={"title": "x", "files": files})
    assert r.status_code in (400, 422)
    if why:
        assert why in r.json()["detail"]


def test_a_project_can_carry_its_exercise(client):
    me = _headers()
    project = client.post(f"{API}/projects", headers=me, json={
        "title": "Practice: sum", "major": "computer-science", "topic": "arrays",
        "files": [{"path": "main.py", "content": EXERCISE["starter"]}], "exercise": EXERCISE,
    }).json()
    assert project["exercise"]["tests"] == EXERCISE["tests"]
    assert client.get(f"{API}/projects", headers=me).json()[0]["has_exercise"] is True


def test_an_exercise_is_written_once_then_kept(client):
    client.tutor.reply = "```json\n" + json.dumps({"exercise": EXERCISE}) + "\n```"
    body = {"major": "computer-science", "topic": "hash-tables", "language": "en"}
    first = client.post(f"{API}/exercise", headers=_headers(), json=body)
    assert first.status_code == 200 and first.json()["exercise"]["title"] == "Sum of a list"
    prompt = client.tutor.calls[0]["message"]
    assert "«Hash tables»" in prompt and "assert statements" in prompt and "check(condition, message)" in prompt
    assert client.post(f"{API}/exercise", headers=_headers("b@example.com"), json=body).json() == first.json()
    assert len(client.tutor.calls) == 1  # kept: the model isn't asked again


def test_a_lesson_with_nothing_to_code_is_remembered_too(client):
    client.tutor.reply = '{"exercise": null}'
    body = {"major": "computer-science", "topic": "github", "language": "km"}
    assert client.post(f"{API}/exercise", headers=_headers(), json=body).json() == {"exercise": None}
    assert client.post(f"{API}/exercise", headers=_headers("b@example.com"), json=body).json() == {"exercise": None}
    assert len(client.tutor.calls) == 1


def test_an_unusable_exercise_is_not_kept(client):
    client.tutor.reply = json.dumps({"exercise": {**EXERCISE, "solution": "def total(numbers) return 0"}})
    body = {"major": "computer-science", "topic": "hash-tables", "language": "en"}
    assert client.post(f"{API}/exercise", headers=_headers(), json=body).status_code == 502
    client.tutor.reply = json.dumps({"exercise": EXERCISE})
    assert client.post(f"{API}/exercise", headers=_headers("b@example.com"), json=body).json()["exercise"]["title"] == "Sum of a list"


@pytest.mark.parametrize("body", [
    {"major": "english", "topic": "present-simple", "language": "en"},  # no coding practice in this major
    {"major": "computer-science", "topic": "foundations", "language": "en"},  # an area, not a lesson
    {"major": "computer-science", "topic": "no-such-topic", "language": "en"},
])
def test_exercises_only_for_lessons_of_coding_majors(client, body):
    assert client.post(f"{API}/exercise", headers=_headers(), json=body).status_code == 404
    assert client.tutor.calls == []


def test_parse_exercise_checks_what_the_model_wrote():
    assert code_lab.parse_exercise('Sure! {"exercise": null}') is None
    js = {**EXERCISE, "language": "javascript", "tests": 'check(total([1]) === 1, "one number")'}
    assert code_lab.parse_exercise(json.dumps({"exercise": js}))["language"] == "javascript"
    for bad in (
        "no json here",
        json.dumps({"exercise": {**EXERCISE, "language": "rust"}}),
        json.dumps({"exercise": {**EXERCISE, "tests": "print(total([1]))"}}),  # no checks
        json.dumps({"exercise": {**js, "tests": "console.log(total([1]))"}}),
        json.dumps({"exercise": {**EXERCISE, "task": ""}}),
    ):
        with pytest.raises(ValueError):
            code_lab.parse_exercise(bad)


def test_help_explains_the_learners_code_and_error(client):
    me = _headers()
    r = client.post(f"{API}/help", headers=me, json={
        "files": [{"path": "util.py", "content": "X = 1"}, {"path": "main.py", "content": "print(nam)"}],
        "active": "main.py", "output": "NameError: name 'nam' is not defined", "language": "km",
    })
    events = _events(r)
    assert "".join(e.get("content", "") for e in events) == "An explanation with the fix." and events[-1] == {"done": True}
    call = client.tutor.calls[0]
    assert call["mode"] == "learn" and call["response_language"] == "km"
    message = call["message"]
    assert message.index("main.py (open in the editor)") < message.index("util.py")  # the open file first
    assert "NameError: name 'nam' is not defined" in message and "Why doesn't this work" in message
    assert "show the fix" in message


def test_help_with_an_exercise_guides_instead_of_solving(client):
    me = _headers()
    project = client.post(f"{API}/projects", headers=me, json={
        "title": "Practice", "files": [{"path": "main.py", "content": EXERCISE["starter"]}], "exercise": EXERCISE,
    }).json()
    client.post(f"{API}/help", headers=me, json={
        "files": [{"path": "main.py", "content": EXERCISE["starter"]}], "active": "main.py",
        "question": "Where do I start?", "project": project["id"], "language": "en",
    })
    message = client.tutor.calls[0]["message"]
    assert EXERCISE["task"] in message and "Don't write the whole solution" in message and "Where do I start?" in message
    # Someone else's project id brings no exercise along.
    client.post(f"{API}/help", headers=_headers("b@example.com"), json={
        "files": [{"path": "main.py", "content": ""}], "active": "main.py", "project": project["id"], "language": "en",
    })
    assert EXERCISE["task"] not in client.tutor.calls[1]["message"]
