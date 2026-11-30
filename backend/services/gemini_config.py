"""Shared Gemini model metadata and GenerateContentConfig builder."""
from __future__ import annotations

from typing import Any, Optional

from google.genai import types

from config import settings

DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen"
GEMINI_4_MIN_OUTPUT_TOKENS = 32768
GEMINI_4_THINKING_LEVELS = ("low", "medium", "high", "xhigh")
LIGHTWEIGHT_FALLBACK_MODELS = (
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
    "gemini-3.8-flash",
)
RATE_LIMIT_MARKERS = (
    "429", "resource_exhausted", "quota", "rate limit", "ratelimit",
    "too many requests", "overloaded", "high demand", "unavailable",
    "503", "servererror", "404",
)

_MODEL_DISPLAY_NAMES = {
    "gemini-4-hydrogen": "Google Gemini 4 Hydrogen",
    "gemini-4-neon": "Google Gemini 4 Neon",
    "gemini-4-carbon": "Google Gemini 4 Carbon",
    "gemini-4-argon": "Google Gemini 4 Argon",
    "gemini-3.8-flash": "Google Gemini 3.8 Flash",
    "gemini-3.7-flash": "Google Gemini 3.7 Flash",
    "gemini-3.6-flash": "Google Gemini 3.6 Flash",
    "gemini-3.5-flash-lite": "Google Gemini 3.5 Flash-Lite",
}


def is_gemini_4(model: Optional[str]) -> bool:
    """Return True for Gemini 4 series models (Hydrogen, Neon, Carbon, Argon)."""
    return bool(model and model.strip().lower().startswith("gemini-4"))


def gemini_display_name(model: Optional[str]) -> str:
    """Human-readable label for a configured Gemini model ID."""
    key = (model or DEFAULT_GEMINI_MODEL).strip()
    return _MODEL_DISPLAY_NAMES.get(key.lower(), f"Google {key}")


def resolve_thinking_level(level: Optional[str], default: str = "medium") -> str:
    """Normalize thinking_level for Gemini 4 models (maps 'minimal' -> 'LOW')."""
    fallback = default.strip().lower() if default and default.strip().lower() in GEMINI_4_THINKING_LEVELS else "medium"
    norm = (level or "").strip().lower()
    if norm == "minimal":
        return "LOW"
    if norm in GEMINI_4_THINKING_LEVELS:
        return norm.upper()
    return fallback.upper()


def build_generate_config(
    model: Optional[str],
    *,
    system_instruction: Optional[str] = None,
    temperature: Optional[float] = None,
    max_output_tokens: Optional[int] = None,
    thinking_level: Optional[str] = None,
    tools: Any = None,
    response_mime_type: Optional[str] = None,
    response_schema: Any = None,
) -> types.GenerateContentConfig:
    """Build a GenerateContentConfig tailored to the target Gemini model family.

    Gemini 4 models reject thinking_budget and 'minimal' thinking_level, ignore
    temperature, and share max_output_tokens across thinking and visible output.
    """
    kwargs: dict[str, Any] = {}
    if system_instruction is not None:
        kwargs["system_instruction"] = system_instruction
    if tools is not None:
        kwargs["tools"] = tools
    if response_mime_type is not None:
        kwargs["response_mime_type"] = response_mime_type
    if response_schema is not None:
        kwargs["response_schema"] = response_schema

    if is_gemini_4(model):
        if max_output_tokens is not None:
            kwargs["max_output_tokens"] = max(int(max_output_tokens), GEMINI_4_MIN_OUTPUT_TOKENS)
        configured_level = thinking_level if thinking_level is not None else getattr(settings, "gemini_thinking_level", "medium")
        kwargs["thinking_config"] = types.ThinkingConfig(
            thinking_level=resolve_thinking_level(configured_level)
        )
    else:
        if temperature is not None:
            kwargs["temperature"] = temperature
        if max_output_tokens is not None:
            kwargs["max_output_tokens"] = max_output_tokens

    return types.GenerateContentConfig(**kwargs)


def is_rate_limited(exc: BaseException) -> bool:
    """Return True if an exception indicates quota, rate limit, or transient model unavailability."""
    s = str(exc).lower()
    return any(m in s for m in RATE_LIMIT_MARKERS)


async def generate_with_model_fallback(
    primary_model: str,
    contents: Any,
    config_for_model: Any,
    *,
    fallbacks: tuple[str, ...] = LIGHTWEIGHT_FALLBACK_MODELS,
) -> Any:
    """Run workspace_ai._generate_content on primary_model and fall back on quota/503/404."""
    from services import workspace_ai

    candidates = list(dict.fromkeys([primary_model, *fallbacks]))
    last_err: Optional[BaseException] = None
    for model in candidates:
        try:
            return await workspace_ai._generate_content(
                model=model,
                contents=contents,
                config=config_for_model(model),
            )
        except Exception as exc:
            last_err = exc
            if not is_rate_limited(exc):
                raise
    raise last_err  # type: ignore[misc]
