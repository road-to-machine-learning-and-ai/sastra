"""Tests for the tool registry: listing, execution, and arg safety."""
import asyncio
import inspect

from services import tools as tool_registry


def test_tools_listed():
    names = {t["name"] for t in tool_registry.list_tools()}
    assert {"web_fetch", "cambodia_directory_search", "calculator", "rag_query"} <= names
    # Live web tools are always available (not agent-gated).
    assert {"web_search", "todays_announcements", "image_search"} <= names


def test_calculator_tool():
    out = asyncio.run(tool_registry.run_tool("calculator", {"expression": "2**10"}))
    assert out.strip() == "1024"


def test_calculator_rejects_names():
    out = asyncio.run(tool_registry.run_tool("calculator", {"expression": "__import__('os')"}))
    assert "error" in out.lower()


def test_directory_search_finds_fintech():
    out = asyncio.run(tool_registry.run_tool("cambodia_directory_search", {"query": "fintech"}))
    assert "Wing" in out or "ABA" in out or "Bakong" in out


def test_cambodia_knowledge_lookup():
    out = asyncio.run(tool_registry.run_tool("cambodia_knowledge_lookup", {"query": "Angkor Wat"}))
    assert "Suryavarman II" in out or "Angkor" in out

    out_food = asyncio.run(tool_registry.run_tool("cambodia_knowledge_lookup", {"query": "Fish Amok"}))
    assert "Amok" in out_food or "kroeung" in out_food.lower()


def test_unknown_tool():
    out = asyncio.run(tool_registry.run_tool("nonexistent", {}))
    assert "unknown tool" in out.lower()


def test_web_fetch_result_has_clickable_source_link():
    # web_fetch should lead with a markdown link the UI renders as clickable.
    src = inspect.getsource(tool_registry.web_fetch)
    assert "Open original page" in src and "[Open original page]" in src


def test_web_search_formats_results_as_markdown_links():
    src = inspect.getsource(tool_registry.web_search)
    # Both the Tavily and DuckDuckGo paths build [title](url) links.
    assert "]({" in src


# ---------------------------------------------------------------- agent workspace retrieval

def test_agent_tools_hidden_when_disabled():
    # Default test config has agent mode off, so the agent_* tools must not be
    # advertised to the model.
    names = {t["name"] for t in tool_registry.list_tools()}
    assert not any(n.startswith("agent_") for n in names)


def test_agent_tools_read_workspace(tmp_path, monkeypatch):
    from services.agent import workspace as ws_mod
    from config import settings

    (tmp_path / "hello.py").write_text("print('hi')\n", encoding="utf-8")
    (tmp_path / "pkg").mkdir()
    (tmp_path / "pkg" / "mod.py").write_text("VALUE = 42\n", encoding="utf-8")
    (tmp_path / ".env").write_text("SECRET=1\n", encoding="utf-8")

    monkeypatch.setattr(settings, "agent_enabled", True)
    ws_mod.set_workspace(tmp_path)
    try:
        # Tools are now advertised.
        names = {t["name"] for t in tool_registry.list_tools()}
        assert {"agent_read_file", "agent_list_dir", "agent_project_tree", "agent_search"} <= names

        # Read a file.
        out = asyncio.run(tool_registry.run_tool("agent_read_file", {"path": "hello.py"}))
        assert "print('hi')" in out

        # List the root (secrets hidden).
        listing = asyncio.run(tool_registry.run_tool("agent_list_dir", {"path": "."}))
        assert "hello.py" in listing and ".env" not in listing

        # Search finds a symbol.
        found = asyncio.run(tool_registry.run_tool("agent_search", {"pattern": "VALUE"}))
        assert "mod.py" in found and "42" in found

        # Secrets are never readable through the tool.
        secret = asyncio.run(tool_registry.run_tool("agent_read_file", {"path": ".env"}))
        assert "refus" in secret.lower() or "secret" in secret.lower()
    finally:
        ws_mod._active = None


def test_agent_tools_report_when_no_workspace(monkeypatch):
    from services.agent import workspace as ws_mod
    from config import settings

    monkeypatch.setattr(settings, "agent_enabled", True)
    ws_mod._active = None
    out = asyncio.run(tool_registry.run_tool("agent_list_dir", {"path": "."}))
    assert "no agent workspace" in out.lower()
