"""Application configuration loaded from environment variables."""
from pydantic_settings import BaseSettings
from typing import List
from pathlib import Path


class Settings(BaseSettings):
    # --- Gemini ---
    gemini_api_key: str = ""
    # Extra Gemini keys for rotation when one is rate-limited (comma-separated).
    # The primary gemini_api_key is always tried first, then these in order.
    gemini_api_keys: str = ""

    # --- Image generation (Pollinations) ---
    # Without a key the free tier makes one picture every 45 seconds per server. A server key (sk_…)
    # from https://enter.pollinations.ai uses gen.pollinations.ai, with no wait.
    pollinations_api_key: str = ""
    gemini_model: str = "gemini-4-hydrogen"
    gemini_temperature: float = 0.3
    gemini_max_tokens: int = 32768
    # Thinking level for Gemini 4 models: low, medium, high, or xhigh ("minimal" is unsupported).
    gemini_thinking_level: str = "medium"

    stream_default: bool = True
    stream_fallback_timeout_ms: int = 1200

    # --- Ollama (local) ---
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "gemma4:latest"

    # --- Ollama Cloud ---
    ollama_cloud_base_url: str = "http://localhost:11434"
    ollama_api_key: str = ""
    ollama_cloud_model: str = "minimax-m3:cloud"

    # --- Coarena (OpenAI-compatible API) ---
    coarena_api_key: str = ""
    coarena_base_url: str = "https://coarena.ai/api/v1"
    coarena_model: str = "gemini-3-8-flash"

    # --- App ---
    app_name: str = "SASTRA AI Assistant"
    app_version: str = "0.2.0"
    # Off by default so a deployment never runs with debug logging + auto-reload.
    # Set DEBUG=true in backend/.env for local development.
    debug: bool = False
    default_provider: str = "gemini"

    # --- Database (PostgreSQL) ---
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/cambo_ai"

    # --- CORS ---
    # Production frontends must be listed explicitly in ALLOWED_ORIGINS
    # (e.g. https://sastra.example.com). Same-origin deployments behind the
    # bundled nginx proxy don't need CORS at all.
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"
    # Local development and LAN testing (phones on the same Wi-Fi) only. This
    # used to also match every *.vercel.app / *.pages.dev / *.hf.space /
    # *.onrender.com / *.koyeb.app site — i.e. anyone's app on those hosts.
    cors_origin_regex: str = (
        r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|"
        r"172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$"
    )

    # --- RAG / Embeddings ---
    rag_dir: str = "./data/rag"
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    rag_chunk_size: int = 800  # chars per chunk
    rag_chunk_overlap: int = 120
    rag_top_k: int = 5

    # --- Upload limits ---
    max_image_mb: int = 8
    max_document_mb: int = 25

    # --- Rate limiting (per-IP) ---
    rate_limit_per_minute: int = 30

    # --- Web fetch (used by tools) ---
    web_fetch_timeout_seconds: float = 15.0
    web_fetch_max_chars: int = 60_000
    web_fetch_user_agent: str = "SASTRA-AI/0.2 (+https://sastra-ai.local)"

    # --- Tavily web research ---
    tavily_api_key: str = ""
    tavily_search_depth: str = "basic"
    tavily_max_results: int = 5

    # --- Agent (autonomous coding mode) ---
    # Disabled by default: the agent reads local files and executes commands, so
    # it must never be reachable on a public deployment.
    agent_enabled: bool = False
    agent_workspace_root: str = ""
    agent_max_rounds: int = 24
    agent_command_timeout: float = 90.0
    # Comma-separated executables the agent may run. Empty = built-in safe default.
    agent_allowed_commands: str = ""
    # Require an authenticated admin for every agent endpoint.
    agent_require_admin: bool = True

    # --- JWT Auth ---
    jwt_secret: str = ""

    # --- Metrics ---
    # Bearer token required by GET /metrics (Prometheus scrape target).
    # Empty = no auth check (fine for local dev); set one before deploying.
    metrics_token: str = ""

    # --- Generated images ---
    # Where generated images are written; served by the backend at /generated.
    # Empty = frontend/public/generated (so the Vite dev server can serve them too).
    generated_images_dir: str = ""

    # --- Files workspace ---
    # Where uploaded originals are stored (<dir>/<owner>/<file>/original.<ext>).
    # Empty = backend/data/workspace.
    workspace_dir: str = ""
    # Gemini model that transcribes pages. Empty = GEMINI_MODEL. A model tuned on Google Cloud is
    # set by its endpoint (projects/<project>/locations/<region>/endpoints/<id>) and is called with
    # Google Cloud credentials (GOOGLE_APPLICATION_CREDENTIALS) instead of GEMINI_API_KEY; pages it
    # can't read are retried on GEMINI_MODEL.
    transcription_model: str = ""
    # Where Files transcription runs: "gemini" (Google's API with GEMINI_API_KEY, TRANSCRIPTION_MODEL)
    # or "coarena" (COARENA_API_KEY; PDF pages are sent as images, since Coarena only reads images).
    transcription_provider: str = "gemini"
    # Coarena model that transcribes pages. Empty = COARENA_MODEL, which is also the one pages are
    # retried on when this model fails.
    coarena_transcription_model: str = ""
    # Gemini model that writes news summaries. Empty = GEMINI_MODEL.
    news_summary_model: str = ""
    # Gemini model that suggests follow-up questions and quick actions under chat replies:
    # a light, low-cost one is enough. Empty = GEMINI_MODEL.
    suggestions_model: str = ""
    # Languages the hourly news collector writes summaries in ahead of time (comma-separated,
    # e.g. "km,en"), so opening a story is instant. Others are written when a reader asks.
    # Empty = none ahead of time.
    news_prepare_languages: str = "km"

    @property
    def origins_list(self) -> List[str]:
        return [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def gemini_key_list(self) -> List[str]:
        """All Gemini API keys to try, primary first, then extras, de-duplicated."""
        keys: List[str] = []
        for raw in (self.gemini_api_key, self.gemini_api_keys):
            for k in (raw or "").split(","):
                k = k.strip()
                if k and k not in keys:
                    keys.append(k)
        return keys

    @property
    def generated_images_path(self) -> Path:
        if self.generated_images_dir:
            p = Path(self.generated_images_dir)
        else:
            p = Path(__file__).resolve().parent.parent / "frontend" / "public" / "generated"
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def rag_dir_path(self) -> Path:
        p = Path(self.rag_dir)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def workspace_path(self) -> Path:
        if self.workspace_dir:
            return Path(self.workspace_dir).resolve()
        return Path(__file__).resolve().parent / "data" / "workspace"

    @property
    def transcription_model_name(self) -> str:
        return self.transcription_model or self.gemini_model

    @property
    def transcribes_with_coarena(self) -> bool:
        return self.transcription_provider.strip().lower() == "coarena"

    @property
    def coarena_transcription_model_name(self) -> str:
        return self.coarena_transcription_model or self.coarena_model

    @property
    def max_image_bytes(self) -> int:
        return self.max_image_mb * 1024 * 1024

    @property
    def max_document_bytes(self) -> int:
        return self.max_document_mb * 1024 * 1024

    class Config:
        env_file = ".env"
        case_sensitive = False
        extra = "ignore"


settings = Settings()


def update_env_variable(key: str, value: str):
    """Updates a configuration variable in memory and persists to .env file if writable."""
    import re
    setattr(settings, key.lower(), value)

    try:
        env_file = Path(__file__).resolve().parent / ".env"
        if not env_file.exists():
            env_file.write_text(f"{key}={value}\n", encoding="utf-8")
            return

        content = env_file.read_text(encoding="utf-8")
        pattern = re.compile(rf"^{re.escape(key)}=.*$", re.MULTILINE)
        if pattern.search(content):
            new_content = pattern.sub(f"{key}={value}", content)
        else:
            new_content = content.rstrip() + f"\n{key}={value}\n"
        env_file.write_text(new_content, encoding="utf-8")
    except Exception as e:
        import logging
        logging.getLogger("cambo.config").warning("Could not persist %s to .env: %s", key, e)

