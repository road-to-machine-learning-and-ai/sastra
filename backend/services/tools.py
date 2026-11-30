"""Tool registry for agentic / function-calling mode.

Each tool is a plain async or sync function decorated with @register_tool, with a
name, description, and a JSON-schema `parameters` block. The Gemini tool-calling
loop (tool_runner.py) reads these and executes them. Results are returned as
strings; we cap length before sending back to the model.
"""
from __future__ import annotations
import math
import json
import re
from typing import Callable, Dict, Any, List

from services.rag_store import rag_store


_TOOLS: Dict[str, dict] = {}
_RESULT_CHAR_CAP = 4000


def register_tool(name: str, description: str, parameters: dict, *, agent_only: bool = False):
    def deco(fn: Callable):
        _TOOLS[name] = {
            "name": name,
            "description": description,
            "parameters": parameters,
            "fn": fn,
            # agent_only tools read the local agent workspace and are hidden from
            # the model unless agent mode is enabled with an open workspace.
            "agent_only": agent_only,
        }
        return fn
    return deco


def _agent_available() -> bool:
    """True when the agent workspace can be read (feature flag + open root)."""
    from config import settings
    if not settings.agent_enabled:
        return False
    from services.agent.workspace import current_root
    return current_root() is not None


def list_tools() -> List[dict]:
    agent_ok = _agent_available()
    return [
        {"name": t["name"], "description": t["description"], "parameters": t["parameters"]}
        for t in _TOOLS.values()
        if agent_ok or not t.get("agent_only")
    ]


def get_tool(name: str) -> dict | None:
    return _TOOLS.get(name)


async def run_tool(name: str, args: dict) -> str:
    tool = _TOOLS.get(name)
    if not tool:
        return f"[error] unknown tool: {name}"
    try:
        result = tool["fn"](**args)
        if hasattr(result, "__await__"):
            result = await result
        text = result if isinstance(result, str) else json.dumps(result, ensure_ascii=False, default=str)
        if len(text) > _RESULT_CHAR_CAP:
            text = text[:_RESULT_CHAR_CAP] + "\n…[truncated]"
        return text
    except Exception as e:  # surface tool errors to the model
        return f"[tool error] {type(e).__name__}: {e}"


# ------------------------------------------------------------------
# Default tools
# ------------------------------------------------------------------

@register_tool(
    "web_fetch",
    "Fetch a public web page or URL and return its cleaned text. Use to get "
    "current info, docs, or pages the user references.",
    {
        "type": "object",
        "properties": {
            "url": {"type": "string", "description": "Fully-qualified http(s) URL to fetch."}
        },
        "required": ["url"],
    },
)
def web_fetch(url: str) -> str:
    from config import settings
    from services.url_guard import safe_client
    timeout = settings.web_fetch_timeout_seconds
    headers = {"User-Agent": settings.web_fetch_user_agent, "Accept": "*/*"}
    # safe_client blocks localhost/private/metadata addresses on every redirect hop.
    with safe_client(timeout=timeout, follow_redirects=True) as client:
        resp = client.get(url, headers=headers)
        resp.raise_for_status()
        body = resp.text
    body = re.sub(r"(?is)<(script|style|head).*?</\1>", " ", body)
    body = re.sub(r"(?is)<[^>]+>", " ", body)
    body = re.sub(r"\s+", " ", body).strip()
    text = body[: settings.web_fetch_max_chars]
    # Lead with a clickable source link so the user can open the original page.
    return f"Source: [Open original page]({url})\n\n{text}"


@register_tool(
    "cambodia_directory_search",
    "Search the curated Cambodia tech & ecosystem directory for companies, hubs, "
    "government agencies, and events. Use when the user asks about Khmer tech "
    "organizations or local services.",
    {
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "Search keywords, e.g. 'fintech', 'co-working Phnom Penh'."}
        },
        "required": ["query"],
    },
)
def cambodia_directory_search(query: str) -> str:
    import json
    from pathlib import Path
    data_file = Path(__file__).resolve().parent.parent / "data" / "kh_tech_directory.json"
    if not data_file.exists():
        return "[error] Cambodia directory data file is missing."
    try:
        companies = json.loads(data_file.read_text(encoding="utf-8"))
    except Exception as e:
        return f"[error] directory unavailable: {e}"
    q = query.lower()
    hits = []
    for c in companies:
        hay = " ".join([
            c.get("name", ""),
            c.get("description", ""),
            c.get("category", ""),
            " ".join(c.get("tags", [])),
        ]).lower()
        if q in hay or any(tok in hay for tok in q.split()):
            hits.append(c)
    if not hits:
        return "No matching entries in the Cambodia directory."
    out = []
    for c in hits[:8]:
        out.append(f"- {c.get('name')} ({c.get('category')}): {c.get('description')}")
    return "\n".join(out)


@register_tool(
    "cambodia_knowledge_lookup",
    "Lookup verified encyclopedia facts about Cambodia including historical eras (Angkor, Funan, Chenla), "
    "kings, temples, 25 provinces, UNESCO heritage, traditional festivals (Khmer New Year, Pchum Ben, Bon Om Touk), "
    "cuisine recipes, Khmer linguistics, and Bakong fintech.",
    {
        "type": "object",
        "properties": {
            "query": {
                "type": "string",
                "description": "Topic or keyword, e.g. 'Angkor Wat', 'Pchum Ben', 'Fish Amok', 'Bakong', 'Siem Reap', 'Jayavarman VII'."
            }
        },
        "required": ["query"],
    },
)
def cambodia_knowledge_lookup(query: str) -> str:
    import json
    from pathlib import Path
    data_file = Path(__file__).resolve().parent.parent / "data" / "cambodia_encyclopedia.json"
    if not data_file.exists():
        return "[error] Cambodia encyclopedia data file is missing."
    try:
        encyclopedia = json.loads(data_file.read_text(encoding="utf-8"))
    except Exception as e:
        return f"[error] Encyclopedia unavailable: {e}"

    q = query.lower().strip()
    results = []

    # Search History
    for era in encyclopedia.get("history", []):
        hay = json.dumps(era, ensure_ascii=False).lower()
        if q in hay or any(tok in hay for tok in q.split()):
            results.append(f"[History: {era.get('era')} ({era.get('period')})]\n{era.get('summary')}\nKey Figures: {', '.join(era.get('key_figures', []))}\nSignificance: {era.get('significance')}")

    # Search Geography & Provinces
    geo = encyclopedia.get("geography_provinces", {})
    cap = geo.get("capital", {})
    if q in json.dumps(cap, ensure_ascii=False).lower() or any(tok in json.dumps(cap, ensure_ascii=False).lower() for tok in q.split()):
        results.append(f"[Capital: {cap.get('name')}]\n{cap.get('geography')}\nLandmarks: {', '.join(cap.get('landmarks', []))}\nRole: {cap.get('role')}")

    for prov in geo.get("provinces", []):
        hay = json.dumps(prov, ensure_ascii=False).lower()
        if q in hay or any(tok in hay for tok in q.split() if len(tok) > 2):
            results.append(f"[Province: {prov.get('name')}]\n{prov.get('highlights')}")

    # Search UNESCO Heritage
    for t in encyclopedia.get("unesco_heritage", {}).get("tangible", []):
        hay = json.dumps(t, ensure_ascii=False).lower()
        if q in hay or any(tok in hay for tok in q.split() if len(tok) > 2):
            results.append(f"[UNESCO Tangible: {t.get('site')} ({t.get('year')})]\n{t.get('description')}")

    for i in encyclopedia.get("unesco_heritage", {}).get("intangible", []):
        hay = json.dumps(i, ensure_ascii=False).lower()
        if q in hay or any(tok in hay for tok in q.split() if len(tok) > 2):
            results.append(f"[UNESCO Intangible: {i.get('element')} ({i.get('year')})]\n{i.get('description')}")

    # Search Culture & Festivals
    for fest in encyclopedia.get("culture_and_festivals", []):
        hay = json.dumps(fest, ensure_ascii=False).lower()
        if q in hay or any(tok in hay for tok in q.split() if len(tok) > 2):
            rituals_text = json.dumps(fest.get('rituals'), ensure_ascii=False) if isinstance(fest.get('rituals'), list) else fest.get('rituals')
            results.append(f"[Festival: {fest.get('name')} - Timing: {fest.get('timing')}]\nRituals: {rituals_text}")

    # Search Culinary
    for dish in encyclopedia.get("culinary_treasures", []):
        hay = json.dumps(dish, ensure_ascii=False).lower()
        if q in hay or any(tok in hay for tok in q.split() if len(tok) > 2):
            results.append(f"[Cuisine: {dish.get('dish')}]\n{dish.get('description')}")

    # Search Fintech
    fintech = encyclopedia.get("fintech_and_digital_economy", {})
    if q in json.dumps(fintech, ensure_ascii=False).lower() or any(tok in json.dumps(fintech, ensure_ascii=False).lower() for tok in q.split() if len(tok) > 2):
        bakong = fintech.get("bakong_system", {})
        results.append(f"[Fintech Bakong System]\nTechnology: {bakong.get('technology')}\nSignificance: {bakong.get('significance')}\nCross-border: {bakong.get('cross_border_interoperability')}")

    # Search Language
    lang = encyclopedia.get("khmer_language_linguistics", {})
    if q in json.dumps(lang, ensure_ascii=False).lower() or any(tok in json.dumps(lang, ensure_ascii=False).lower() for tok in q.split() if len(tok) > 2):
        results.append(f"[Khmer Linguistics]\nOverview: {lang.get('alphabet_overview')}\nConsonants: {lang.get('consonants')}\nVowels: {lang.get('vowels')}\nRegisters: {lang.get('registers_politeness')}")

    if not results:
        return f"No specific encyclopedia entry found for '{query}'. You may use general knowledge or web research."

    return "\n\n".join(results[:5])


def _safe_calc_eval(node, env):
    import ast
    if isinstance(node, ast.Expression):
        return _safe_calc_eval(node.body, env)
    if isinstance(node, ast.Constant):
        if isinstance(node.value, (int, float)):
            return node.value
        raise ValueError("Only numbers allowed.")
    if isinstance(node, ast.Name):
        if node.id in env:
            return env[node.id]
        raise ValueError(f"Unknown symbol: {node.id}")
    if isinstance(node, ast.UnaryOp):
        val = _safe_calc_eval(node.operand, env)
        if isinstance(node.op, ast.UAdd):
            return +val
        if isinstance(node.op, ast.USub):
            return -val
    if isinstance(node, ast.BinOp):
        left = _safe_calc_eval(node.left, env)
        right = _safe_calc_eval(node.right, env)
        if isinstance(node.op, ast.Add):
            return left + right
        if isinstance(node.op, ast.Sub):
            return left - right
        if isinstance(node.op, ast.Mult):
            return left * right
        if isinstance(node.op, ast.Div):
            return left / right
        if isinstance(node.op, ast.FloorDiv):
            return left // right
        if isinstance(node.op, ast.Mod):
            return left % right
        if isinstance(node.op, ast.Pow):
            return left ** right
    if isinstance(node, ast.Call):
        func = _safe_calc_eval(node.func, env)
        if callable(func):
            args = [_safe_calc_eval(arg, env) for arg in node.args]
            return func(*args)
    raise ValueError("Unsupported mathematical syntax.")


@register_tool(
    "calculator",
    "Evaluate a safe arithmetic/units expression. Supports + - * / ** and math "
    "functions via Python's math module. No assignments or names.",
    {
        "type": "object",
        "properties": {
            "expression": {"type": "string", "description": "e.g. '2**10', 'sqrt(144) + 3*4'"}
        },
        "required": ["expression"],
    },
)
def calculator(expression: str) -> str:
    import ast
    env = {k: getattr(math, k) for k in dir(math) if not k.startswith("_")}
    parsed = ast.parse(expression.strip(), mode="eval")
    result = _safe_calc_eval(parsed, env)
    return str(result)


@register_tool(
    "rag_query",
    "Search the user's uploaded RAG documents for relevant passages. Use this to "
    "answer questions grounded in the documents the user has provided.",
    {
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "The search query to run over the documents."},
            "document_ids": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Optional subset of document IDs to search. Omit to search all.",
            },
        },
        "required": ["query"],
    },
)
def rag_query(query: str, document_ids: list | None = None) -> str:
    from services.request_context import current_user, can_access_document
    # Only search documents the user behind this chat request may see.
    user = current_user.get()
    visible = [d.id for d in rag_store.list() if can_access_document(user, d.metadata)]
    ids = [i for i in (document_ids or visible) if i in visible]
    if not ids:
        return "No RAG documents are available to search."
    results = rag_store.search(ids, query)
    if not results:
        return "No relevant passages found in the documents."
    out = []
    for r in results:
        out.append(f"[{r['source_label']}] {r['text']}")
    return "\n\n".join(out)


def _search_ddg_lite(query: str, max_results: int = 5) -> List[Dict[str, str]]:
    """Resilient keyless web search via DuckDuckGo (ddgs / duckduckgo_search).

    Tries the maintained `ddgs` package first, then the older `duckduckgo_search`
    import name. Returns [] on any failure so callers can fall through.
    """
    try:
        try:
            from ddgs import DDGS  # newer package name
        except ImportError:
            from duckduckgo_search import DDGS  # older name
        with DDGS() as d:
            hits = list(d.text(query, max_results=max_results))
        results = []
        for h in hits[:max_results]:
            results.append({
                "title": h.get("title", ""),
                "url": h.get("href") or h.get("url", ""),
                "snippet": h.get("body") or h.get("snippet", ""),
            })
        return results
    except Exception:
        return []


@register_tool(
    "web_search",
    "Search the live web for official websites, social media profiles (Facebook, LinkedIn, etc.), "
    "news, companies, technical documentation, and real-time facts.",
    {
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "Search query keywords."},
            "search_depth": {
                "type": "string",
                "enum": ["basic", "advanced"],
                "description": "Depth of search.",
            },
            "max_results": {
                "type": "integer",
                "description": "Number of results to return (default: 5).",
                "minimum": 1,
                "maximum": 10,
            },
        },
        "required": ["query"],
    },
)
def web_search(query: str, search_depth: str | None = None, max_results: int | None = None) -> str:
    from config import settings
    limit = max_results or settings.tavily_max_results or 5

    # 1. Try Tavily if configured
    if settings.tavily_api_key:
        try:
            from tavily import TavilyClient
            client = TavilyClient(api_key=settings.tavily_api_key)
            depth = search_depth or settings.tavily_search_depth or "basic"
            result = client.search(query, search_depth=depth, max_results=limit)
            hits = result.get("results") or []
            if hits:
                out = []
                for i, hit in enumerate(hits[:limit], start=1):
                    title = hit.get("title") or "(untitled)"
                    url = hit.get("url") or ""
                    snippet = (hit.get("content") or "").strip()
                    link = f"[{title}]({url})" if url else title
                    out.append(f"{i}. {link}\n   {snippet}")
                return "\n\n".join(out)
        except Exception:
            pass

    # 2. Fallback to resilient web search
    ddg_hits = _search_ddg_lite(query, max_results=limit)
    if ddg_hits:
        out = []
        for i, hit in enumerate(ddg_hits, start=1):
            link = f"[{hit['title']}]({hit['url']})" if hit.get("url") else hit["title"]
            out.append(f"{i}. {link}\n   {hit['snippet']}")
        return "\n\n".join(out)

    return "No web search results found."


async def commons_images(query: str, limit: int = 3, width: int = 1024) -> List[Dict[str, str]]:
    """Relevant images for a topic from Wikimedia Commons, best first: [{"title", "url"}]
    (url: a thumbnail `width` pixels wide). Raises on network errors; [] when nothing fits."""
    import httpx

    limit = max(1, min(int(limit or 3), 6))
    headers = {"User-Agent": "SastraAI/0.2 (+https://sastra-ai.local)"}

    # Keywords that signal an educational/explanatory visual is what we want.
    diagram_terms = (
        "diagram", "chart", "illustration", "figure", "graph", "schematic",
        "map", "flowchart", "infographic", "plot", "drawing", "painting",
    )
    # Tokens that usually mean the result is off-topic noise for a lesson.
    junk_terms = (
        "cookies", "cookie", "food", "recipe", "cake", "pizza", "burger",
        "meme", "funny", "cartoon", "logo", "icon", "clipart", "sticker",
        "emoji", "screenshot", "photo of", "selfie",
    )
    stop = {
        "what", "is", "are", "the", "a", "an", "how", "does", "do", "can",
        "you", "me", "show", "explain", "describe", "about", "of", "to",
        "and", "with", "please", "tell", "give", "example", "examples", "in",
    }
    keywords = [w for w in re.findall(r"[\w'-]+", query.lower()) if w not in stop and len(w) > 1]
    subject_keywords = [w for w in keywords if w not in diagram_terms and w not in ("image", "images", "picture", "pictures", "photo", "photos")]

    # Fetch a wider candidate pool, then rank and keep the best.
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": 6,  # File: namespace only
        "gsrlimit": max(limit * 4, 8),
        "prop": "imageinfo",
        "iiprop": "url|mime",
        "iiurlwidth": width,
        "format": "json",
    }
    async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
        resp = await client.get(
            "https://commons.wikimedia.org/w/api.php", params=params, headers=headers
        )
        resp.raise_for_status()
        data = resp.json()

    pages = (data.get("query") or {}).get("pages") or {}

    def score(title: str) -> float:
        t = title.lower()
        s = 0.0
        # Reward title overlap with the query keywords.
        matches = 0
        for kw in keywords:
            if kw in t:
                s += 2.0
                if kw in subject_keywords:
                    matches += 1
        # A generic "diagram" match cannot establish that the pictured subject
        # matches the request (for example, Cambodia versus Japan).
        if subject_keywords and matches == 0:
            return 0.0
        # Prefer diagram/illustration-type visuals for lessons.
        if any(d in t for d in diagram_terms):
            s += 1.5
        # Penalise obvious off-topic junk.
        if any(j in t for j in junk_terms):
            s -= 4.0
        return s

    candidates = []
    for page in pages.values():
        info = (page.get("imageinfo") or [{}])[0]
        thumb = info.get("thumburl") or info.get("url")
        mime = info.get("mime", "")
        title = page.get("title", "").replace("File:", "")
        if not thumb or not mime.startswith("image/"):
            continue
        candidates.append((score(title), title, thumb))

    # Keep only relevant results (positive score), best first.
    relevant = [c for c in candidates if c[0] > 0]
    relevant.sort(key=lambda c: c[0], reverse=True)
    return [{"title": title, "url": thumb} for _, title, thumb in relevant[:limit]]


@register_tool(
    "image_search",
    "Find real reference images and diagrams on the web (Wikimedia Commons) for a "
    "topic. Use when a visual would help explain something — e.g. a machine "
    "learning diagram, a historical photo, a map, or a labelled illustration. "
    "Returns ready-to-embed images; include them in your answer with markdown so "
    "the user sees a preview.",
    {
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "What to find an image of, e.g. 'neural network diagram'."},
            "max_results": {
                "type": "integer",
                "description": "Number of images to return (default 3, max 6).",
                "minimum": 1,
                "maximum": 6,
            },
        },
        "required": ["query"],
    },
)
async def image_search(query: str, max_results: int = 3) -> str:
    try:
        images = await commons_images(query, max_results)
    except Exception as e:
        return f"[image search error] {type(e).__name__}: {e}"
    if not images:
        return f"No embeddable images found for '{query}'."
    out = [f"# Images for '{query}'"]
    for image in images:
        out.append(f"![{image['title']}]({image['url']})")
        out.append(f"_{image['title']}_")
    return "\n\n".join(out)


@register_tool(
    "todays_announcements",
    "Fetch today's freshly announced news and headlines from the live Google News "
    "feed (Cambodia + world), with source links. Use when the user asks for today's "
    "announcements, new releases, or the latest news. Optionally filter by topic "
    "(e.g. 'technology', 'business', 'sports') or region ('Cambodia' or 'World').",
    {
        "type": "object",
        "properties": {
            "topic": {
                "type": "string",
                "description": "Optional topic filter: technology, business, startups, politics, sports, health, education, environment, agriculture, culture, government, region, world.",
            },
            "region": {
                "type": "string",
                "enum": ["Cambodia", "World"],
                "description": "Optional region filter (default: both).",
            },
            "max_results": {
                "type": "integer",
                "description": "Number of headlines to return (default 8, max 20).",
                "minimum": 1,
                "maximum": 20,
            },
        },
    },
)
async def todays_announcements(topic: str | None = None, region: str | None = None, max_results: int = 8) -> str:
    from services.news_feed import collect_stories

    limit = max(1, min(int(max_results or 8), 20))
    topic = (topic or "").strip().casefold()
    region = (region or "").strip()

    try:
        stories = await collect_stories()
    except Exception as e:
        return f"[error] could not fetch live headlines: {type(e).__name__}: {e}"

    def matches(s: dict) -> bool:
        if region and s.get("region") != region:
            return False
        if topic and topic not in (s.get("sector", "").casefold() + " " + s.get("title", "").casefold()):
            return False
        return True

    filtered = [s for s in stories if matches(s)][:limit]
    if not filtered:
        return "No matching announcements found for today."

    out = [f"# Today's announcements ({len(filtered)})"]
    for i, s in enumerate(filtered, start=1):
        title = s.get("title", "(untitled)")
        url = s.get("url", "")
        source = s.get("source", "")
        link = f"[{title}]({url})" if url else title
        meta = f" — {source}" if source else ""
        out.append(f"{i}. {link}{meta}")
    return "\n".join(out)


# ------------------------------------------------------------------
# Tool 5: Document Generation Engine (PDF, Word, Markdown, CSV)
# ------------------------------------------------------------------
@register_tool(
    name="generate_document",
    description="Generate a downloadable document file (PDF, Word .docx, Markdown .md, or CSV) for the user. Use this whenever the user asks to create, export, download, or generate a document, report, proposal, summary, or file.",
    parameters={
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "The title of the document (e.g. 'Cambodia Tech Startup Ecosystem Report 2026')",
            },
            "format": {
                "type": "string",
                "enum": ["pdf", "docx", "md", "csv"],
                "description": "File format to generate: 'pdf' for PDF reports, 'docx' for Word documents, 'md' for Markdown, 'csv' for spreadsheets.",
            },
            "content": {
                "type": "string",
                "description": "The structured content of the document. Use standard markdown headers (#, ##, ###), bullet points (-), and clean paragraphs.",
            },
            "subtitle": {
                "type": "string",
                "description": "Optional subtitle or metadata tagline.",
            },
        },
        "required": ["title", "format", "content"],
    },
)
def generate_document(title: str, format: str, content: str, subtitle: str | None = None) -> str:
    from services.doc_generator import doc_generator

    fmt = format.lower().strip()
    if fmt == "pdf":
        meta = doc_generator.generate_pdf(title=title, content=content, subtitle=subtitle)
    elif fmt in ("docx", "doc", "word"):
        meta = doc_generator.generate_docx(title=title, content=content)
    elif fmt in ("csv", "excel"):
        meta = doc_generator.generate_csv(title=title, content=content)
    else:
        meta = doc_generator.generate_markdown(title=title, content=content)

    from services.document_creation import document_block

    return f"The document is ready and saved in My files.\n\n{document_block(meta)}"


@register_tool(
    "generate_image",
    "Generate an ultra-realistic, high-definition 8K raw photographic image from a prompt. "
    "Features authentic Cambodian cultural rendering (traditional silk Sampot Hol, Sbai, Angkor Wat sandstone, natural skin texture, golden hour lighting) "
    "powered by the Flux.1 Realism engine. Supports both Khmer and English prompts.",
    {
        "type": "object",
        "properties": {
            "prompt": {
                "type": "string",
                "description": "The visual prompt for the image to generate (in Khmer or English).",
            },
            "aspect_ratio": {
                "type": "string",
                "enum": ["1:1", "16:9", "9:16", "4:3", "3:4"],
                "description": "Aspect ratio of the generated image: '1:1' for square/portraits, '16:9' for landscapes, '9:16' for phone wallpapers, '4:3' for standard photos. Default is '1:1'.",
            },
        },
        "required": ["prompt"],
    },
)
async def generate_image(prompt: str, aspect_ratio: str = "1:1") -> str:
    from services.image_service import image_service
    res = await image_service.generate_image(prompt=prompt, aspect_ratio=aspect_ratio)
    if res.get("success"):
        return res["markdown"]
    return f"[image error] {res.get('error', 'Failed to generate realistic image')}"


@register_tool(
    "edit_image",
    "Edit or transform an uploaded reference image into an ultra-realistic photographic masterpiece based on user instructions "
    "(e.g. change outfit to royal Khmer silk Sampot, adjust background to sunset Angkor Wat, enhance lighting, add authentic traditional elements).",
    {
        "type": "object",
        "properties": {
            "prompt": {
                "type": "string",
                "description": "The edit instructions describing how to transform the image.",
            },
            "aspect_ratio": {
                "type": "string",
                "enum": ["1:1", "16:9", "9:16", "4:3", "3:4"],
                "description": "Target aspect ratio.",
            },
        },
        "required": ["prompt"],
    },
)
async def edit_image(prompt: str, aspect_ratio: str = "1:1") -> str:
    from services.image_service import image_service
    res = await image_service.generate_image(prompt=prompt, aspect_ratio=aspect_ratio)
    if res.get("success"):
        return res["markdown"]
    return f"[image error] {res.get('error', 'Failed to edit image')}"


@register_tool(
    "khmer_calendar_lookup",
    "Lookup Cambodian real-time date and time (ICT UTC+7 Phnom Penh), convert between Gregorian and Khmer Lunisolar Calendar (Chhankitek ចន្ទគតិ), "
    "check Buddhist holy days (ថ្ងៃសីល - 8th/15th waxing/waning), moon phases (ខ្នើត/រនោច), 12 Zodiac Animal years (ឆ្នាំជូត...កុរ), "
    "10 Sak eras (ឯកស័ក...សំរឹទ្ធិស័ក), Buddhist Era (ព.ស.), and traditional Khmer festivals (ចូលឆ្នាំខ្មែរ, ភ្ជុំបិណ្ឌ, អុំទូក, វិសាខបូជា, មាឃបូជា).",
    {
        "type": "object",
        "properties": {
            "query_type": {
                "type": "string",
                "enum": ["today", "next_holy_day", "convert_date"],
                "description": "Type of query: 'today' for today's complete Cambodian calendar and time, 'next_holy_day' for upcoming ថ្ងៃសីល, 'convert_date' for a specific date.",
            },
            "date": {
                "type": "string",
                "description": "Optional specific ISO date (YYYY-MM-DD) e.g. '2026-09-07' or '2026-10-10'. Defaults to today in Cambodia.",
            },
        },
    },
)
def khmer_calendar_lookup(query_type: str = "today", date: Optional[str] = None) -> str:
    from services.khmer_calendar import (
        get_current_khmer_calendar_context,
        calculate_khmer_lunar,
        find_next_holy_day,
    )
    from datetime import date as dt_date

    if query_type == "next_holy_day":
        nxt = find_next_holy_day()
        if nxt:
            return (
                f"ថ្ងៃសីលបន្ទាប់គឺ៖ {nxt['lunar_str_kh']}\n"
                f"ត្រូវនឹងថ្ងៃសុរិយគតិ៖ {nxt['solar_str_kh']} ({nxt['gregorian_date']})\n"
                f"ប្រភេទថ្ងៃសីល៖ {nxt['holy_day_label']}\n"
                f"រយៈពេល៖ នៅសល់ {nxt['days_away']} ថ្ងៃទៀត។"
            )
        return "មិនអាចរកឃើញថ្ងៃសីលក្នុងអំឡុង ៣០ ថ្ងៃខាងមុខ។"

    if date:
        try:
            parsed_date = dt_date.fromisoformat(date)
            res = calculate_khmer_lunar(parsed_date)
            holy_txt = f"\n• ស្ថានភាពថ្ងៃសីល៖ {res['holy_day_label']}" if res['is_holy_day'] else "\n• ស្ថានភាពថ្ងៃសីល៖ មិនមែនជាថ្ងៃសីល"
            obs_txt = f"\n• ពិធីបុណ្យប្រពៃណី៖ {res['observance']}" if res.get('observance') else ""
            return (
                f"=== KHMER CALENDAR CONVERSION FOR {date} ===\n"
                f"• កាលបរិច្ឆេទសុរិយគតិ៖ {res['solar_str_kh']} ({res['day_en']})\n"
                f"• កាលបរិច្ឆេទចន្ទគតិ៖ {res['lunar_str_kh']}\n"
                f"• ដំណាក់កាលព្រះចន្ទ៖ {res['moon_phase']}"
                f"{holy_txt}{obs_txt}\n"
                f"• ឆ្នាំសត្វ៖ ឆ្នាំ{res['zodiac_year']} | ស័ក៖ {res['stem']} | ពុទ្ធសករាជ៖ {res['lunar_year_be']}"
            )
        except Exception as e:
            return f"[error] invalid date format '{date}': {e}. Please use YYYY-MM-DD."

    return get_current_khmer_calendar_context()


# ------------------------------------------------------------------
# Agent workspace retrieval (read-only)
#
# These let the chat assistant pull real data out of the local agent workspace
# (the project the coding agent is pointed at). They reuse the same confined,
# secret-safe Workspace the agent uses, so chat can never escape the root or read
# .env / keys. Hidden unless agent mode is enabled and a workspace is open.

def _ws_or_message():
    """The active confined workspace, or a string explaining why it's unavailable."""
    from config import settings
    from services.agent.workspace import WorkspaceError, get_workspace
    if not settings.agent_enabled:
        return "Agent mode is disabled, so the workspace cannot be read."
    try:
        return get_workspace()
    except WorkspaceError as e:
        return f"No agent workspace is open: {e}"


@register_tool(
    "agent_read_file",
    "Read a text file from the connected agent workspace (the local project the "
    "coding agent is pointed at). Use when the user asks about files in their "
    "project. Paths are relative to the workspace root; secrets and binaries are "
    "never exposed.",
    {
        "type": "object",
        "properties": {
            "path": {"type": "string", "description": "Workspace-relative file path, e.g. 'src/app.py'."},
            "offset": {"type": "integer", "description": "1-based line to start from (default 1)."},
            "limit": {"type": "integer", "description": "Max lines to return (default 400)."},
        },
        "required": ["path"],
    },
    agent_only=True,
)
def agent_read_file(path: str, offset: int = 1, limit: int = 400) -> str:
    ws = _ws_or_message()
    if isinstance(ws, str):
        return ws
    from services.agent.toolset import _numbered
    text = ws.read_text(path)
    lines = text.splitlines()
    total = len(lines)
    start = max(1, int(offset))
    end = min(total, start + int(limit) - 1)
    if start > total:
        return f"{path} has only {total} lines; offset {start} is past the end."
    body = _numbered("\n".join(lines[start - 1:end]), start=start)
    header = f"# {path} (lines {start}-{end} of {total})\n"
    footer = "" if end >= total else f"\n…[{total - end} more lines — call again with offset={end + 1}]"
    return header + body + footer


@register_tool(
    "agent_list_dir",
    "List the files and folders in a directory of the connected agent workspace. "
    "Use '.' for the workspace root. Ignored/heavy dirs (node_modules, venv, .git) "
    "and secret files are hidden.",
    {
        "type": "object",
        "properties": {
            "path": {"type": "string", "description": "Workspace-relative directory (default '.')."},
        },
    },
    agent_only=True,
)
def agent_list_dir(path: str = ".") -> str:
    ws = _ws_or_message()
    if isinstance(ws, str):
        return ws
    entries = ws.list_dir(path)
    if not entries:
        return f"{path} is empty (or contains only ignored files)."
    lines = [
        f"{'dir ' if e.is_dir else 'file'}  {e.path}" + ("" if e.is_dir else f"  ({e.size:,}B)")
        for e in entries
    ]
    return f"# {path}\n" + "\n".join(lines)


@register_tool(
    "agent_project_tree",
    "Show a shallow project tree of the connected agent workspace so you can see "
    "its structure at a glance. Ignores node_modules, venv, .git and dist.",
    {
        "type": "object",
        "properties": {
            "path": {"type": "string", "description": "Workspace-relative directory to root the tree at (default '.')."},
        },
    },
    agent_only=True,
)
def agent_project_tree(path: str = ".") -> str:
    ws = _ws_or_message()
    if isinstance(ws, str):
        return ws
    return "# Project tree (ignoring node_modules, venv, .git, dist)\n" + "\n".join(ws.tree(path))


@register_tool(
    "agent_search",
    "Search the connected agent workspace for a regex pattern across its text "
    "files (like grep). Returns matching file:line snippets. Use to find where "
    "something is defined or used in the user's project.",
    {
        "type": "object",
        "properties": {
            "pattern": {"type": "string", "description": "Regular expression to search for."},
            "path": {"type": "string", "description": "Workspace-relative directory to search under (default '.')."},
            "glob": {"type": "string", "description": "Optional file glob to limit the search, e.g. '*.py'."},
        },
        "required": ["pattern"],
    },
    agent_only=True,
)
def agent_search(pattern: str, path: str = ".", glob: str = "") -> str:
    import fnmatch
    ws = _ws_or_message()
    if isinstance(ws, str):
        return ws
    try:
        rx = re.compile(pattern, re.IGNORECASE)
    except re.error as e:
        return f"[error] invalid regex '{pattern}': {e}"
    hits: List[str] = []
    files_searched = 0
    cap = 100
    for fpath in ws.walk(path):
        rel = ws.relative(fpath)
        if glob and not (fnmatch.fnmatch(rel, glob) or fnmatch.fnmatch(fpath.name, glob)):
            continue
        if ws.is_binary(fpath):
            continue
        try:
            content = fpath.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        files_searched += 1
        for lineno, line in enumerate(content.splitlines(), 1):
            if rx.search(line):
                hits.append(f"{rel}:{lineno}: {line.strip()[:200]}")
                if len(hits) >= cap:
                    hits.append(f"…[stopped at {cap} matches]")
                    return f"# search '{pattern}' — {len(hits)-1}+ matches in {files_searched} file(s)\n" + "\n".join(hits)
    if not hits:
        return f"No matches for '{pattern}' in {files_searched} file(s) under {path}."
    return f"# search '{pattern}' — {len(hits)} match(es) in {files_searched} file(s)\n" + "\n".join(hits)


