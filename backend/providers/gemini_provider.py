"""Google Gemini Provider Implementation."""

import asyncio
import base64
import logging
from typing import List, Optional, AsyncGenerator, Dict, Any

from google import genai
from google.genai import types

from config import settings
from providers.base import BaseProvider
from prompts.builder import prompt_builder
from services.tool_runner import run_with_tools

logger = logging.getLogger("cambo.providers.gemini")

# Some models (esp. preview/high-demand ones) can hang indefinitely instead of
# erroring out. Bound every per-model attempt so a stuck model fails over to
# the next candidate rather than blocking the request forever.
MODEL_TIMEOUT_SECONDS = 20.0

# Substrings that mean "this key/model is rate-limited or unavailable" — when a
# whole key is exhausted we rotate to the next key rather than failing.
_RATE_LIMIT_MARKERS = (
    "429", "resource_exhausted", "quota", "rate limit", "ratelimit",
    "too many requests", "overloaded", "high demand", "unavailable",
    "503", "servererror", "404",
)


def _is_rate_limited(exc: BaseException) -> bool:
    s = str(exc).lower()
    return any(m in s for m in _RATE_LIMIT_MARKERS)


async def _iter_with_timeout(stream, timeout: float):
    """Wrap an async iterator so a stalled upstream stream raises TimeoutError
    instead of hanging forever, per item."""
    it = stream.__aiter__()
    while True:
        try:
            chunk = await asyncio.wait_for(it.__anext__(), timeout=timeout)
        except StopAsyncIteration:
            return
        yield chunk


def _image_part_from_data(data_url: str) -> "types.Part":
    if "," in data_url:
        header, _, b64 = data_url.partition(",")
        mime = "image/png"
        if header.startswith("data:"):
            mime = header.split(";")[0].replace("data:", "")
        return types.Part.from_bytes(data=base64.b64decode(b64), mime_type=mime)
    return types.Part.from_bytes(data=base64.b64decode(data_url), mime_type="image/png")


class GeminiProvider(BaseProvider):
    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None):
        self._api_key = api_key or settings.gemini_api_key
        self._model = model or getattr(settings, "gemini_model", "gemini-3.6-flash") or "gemini-3.6-flash"

    @property
    def name(self) -> str:
        return "gemini"

    @property
    def default_model(self) -> str:
        return self._model

    def _keys(self) -> List[str]:
        """API keys to try in order: the instance key first, then the configured
        rotation list (so a rate-limited key auto-switches to the next)."""
        keys: List[str] = []
        for k in [self._api_key, *settings.gemini_key_list]:
            if k and k not in keys:
                keys.append(k)
        return keys or [""]

    def _get_client(self, api_key: Optional[str] = None) -> genai.Client:
        return genai.Client(api_key=api_key or self._api_key)

    async def ask(
        self,
        message: str,
        history: Optional[List[Dict[str, Any]]] = None,
        mode: str = "chat",
        image_data: Optional[List[str]] = None,
        image_urls: Optional[List[str]] = None,
        rag_context: Optional[str] = None,
        use_tools: bool = False,
        response_language: Optional[str] = "km",
    ) -> Dict[str, Any]:
        system_instruction = prompt_builder.get_system_prompt(
            mode=mode, rag_context=rag_context, response_language=response_language
        )

        contents: List[Any] = []
        if history:
            for turn in history[-10:]:
                role = turn.get("role", "user")
                text = turn.get("content", "")
                contents.append(types.Content(role=role, parts=[types.Part.from_text(text=text)]))

        wrapped_msg = prompt_builder.wrap_user_message(message, response_language=response_language)
        current_parts: List[Any] = [types.Part.from_text(text=wrapped_msg)]
        if image_data:
            for d in image_data:
                try:
                    current_parts.append(_image_part_from_data(d))
                except Exception as e:
                    logger.warning("Could not decode image_data: %s", e)

        contents.append(types.Content(role="user", parts=current_parts))

        # Dynamic vision vs text model selection and temperature
        temp = 0.1 if image_data else settings.gemini_temperature
        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=temp,
            max_output_tokens=settings.gemini_max_tokens,
        )

        if image_data:
            models_to_try = ["gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash", self._model, "gemini-3.5-flash-lite"]
        else:
            models_to_try = [self._model, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemma-4-31b-it", "gemini-3.5-flash", "gemini-3.6-flash", "gemini-3.7-flash"]
        unique_models = list(dict.fromkeys(models_to_try))

        # Try each API key in turn (rate-limited key -> next key), and within a
        # key each candidate model.
        last_err: Optional[BaseException] = None
        keys = self._keys()
        for ki, key in enumerate(keys):
            client = self._get_client(key)
            if use_tools:
                try:
                    return await run_with_tools(
                        client=client,
                        model=self._model,
                        system_instruction=system_instruction,
                        contents=contents,
                    )
                except Exception as e:
                    last_err = e
                    if _is_rate_limited(e) and ki < len(keys) - 1:
                        logger.warning("Gemini key #%d rate-limited, rotating to next key", ki + 1)
                        continue
                    raise
            for m in unique_models:
                try:
                    resp = await asyncio.wait_for(
                        client.aio.models.generate_content(
                            model=m,
                            contents=contents,
                            config=config,
                        ),
                        timeout=MODEL_TIMEOUT_SECONDS,
                    )

                    tokens = None
                    if resp.usage_metadata and resp.usage_metadata.total_token_count:
                        tokens = resp.usage_metadata.total_token_count

                    return {
                        "answer": resp.text or "",
                        "model": m,
                        "tokens_used": tokens,
                        "tool_calls": [],
                        "citations": [],
                    }
                except asyncio.TimeoutError as e:
                    last_err = e
                    logger.warning("Model %s timed out after %ss, falling back", m, MODEL_TIMEOUT_SECONDS)
                    continue
                except Exception as e:
                    last_err = e
                    if _is_rate_limited(e):
                        logger.warning("Model %s hit error/high-demand, falling back: %s", m, e)
                        # If this was the last model for this key, try the next key.
                        break
                    raise e
            # If every model for this key was rate-limited and another key exists, rotate.
            if ki < len(keys) - 1 and last_err is not None and _is_rate_limited(last_err):
                logger.warning("Gemini key #%d exhausted, rotating to next key", ki + 1)
                continue
        raise last_err

    async def ask_stream(
        self,
        message: str,
        history: Optional[List[Dict[str, Any]]] = None,
        mode: str = "chat",
        image_data: Optional[List[str]] = None,
        image_urls: Optional[List[str]] = None,
        rag_context: Optional[str] = None,
        response_language: Optional[str] = "km",
    ) -> AsyncGenerator[str, None]:
        system_instruction = prompt_builder.get_system_prompt(
            mode=mode, rag_context=rag_context, response_language=response_language
        )

        contents: List[Any] = []
        if history:
            for turn in history[-10:]:
                role = turn.get("role", "user")
                text = turn.get("content", "")
                contents.append(types.Content(role=role, parts=[types.Part.from_text(text=text)]))

        wrapped_msg = prompt_builder.wrap_user_message(message, response_language=response_language)
        current_parts: List[Any] = [types.Part.from_text(text=wrapped_msg)]
        if image_data:
            for d in image_data:
                try:
                    current_parts.append(_image_part_from_data(d))
                except Exception as e:
                    logger.warning("Could not decode image_data: %s", e)

        contents.append(types.Content(role="user", parts=current_parts))

        temp = 0.1 if image_data else settings.gemini_temperature
        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=temp,
            max_output_tokens=settings.gemini_max_tokens,
        )

        if image_data:
            models_to_try = ["gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash", self._model, "gemini-3.5-flash-lite"]
        else:
            models_to_try = [self._model, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemma-4-31b-it", "gemini-3.5-flash", "gemini-3.6-flash", "gemini-3.7-flash"]
        unique_models = list(dict.fromkeys(models_to_try))

        success = False
        last_err: Optional[BaseException] = None
        keys = self._keys()
        for ki, key in enumerate(keys):
            client = self._get_client(key)
            for m in unique_models:
                got_any_chunk = False
                try:
                    response_stream = await asyncio.wait_for(
                        client.aio.models.generate_content_stream(
                            model=m,
                            contents=contents,
                            config=config,
                        ),
                        timeout=MODEL_TIMEOUT_SECONDS,
                    )

                    async for chunk in _iter_with_timeout(response_stream, MODEL_TIMEOUT_SECONDS):
                        if chunk.text:
                            got_any_chunk = True
                            yield chunk.text
                    success = True
                    break
                except asyncio.TimeoutError as e:
                    last_err = e
                    if got_any_chunk:
                        # Already streamed partial content to the client; treat as done
                        # rather than retrying (which would duplicate/confuse output).
                        success = True
                        break
                    logger.warning("Stream model %s timed out after %ss with no output, falling back", m, MODEL_TIMEOUT_SECONDS)
                    continue
                except Exception as e:
                    last_err = e
                    if got_any_chunk:
                        # Partial output already sent; don't retry (would duplicate).
                        success = True
                        break
                    if _is_rate_limited(e):
                        logger.warning("Stream model %s unavailable/overloaded, falling back: %s", m, e)
                        break  # try next key (or give up if last)
                    raise e
            if success:
                break
            # Every model for this key was rate-limited; rotate to the next key.
            if ki < len(keys) - 1 and last_err is not None and _is_rate_limited(last_err):
                logger.warning("Gemini stream key #%d exhausted, rotating to next key", ki + 1)
                continue

        if not success and last_err:
            raise last_err
