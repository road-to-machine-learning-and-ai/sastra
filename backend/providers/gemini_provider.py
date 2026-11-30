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
from services.gemini_config import DEFAULT_GEMINI_MODEL, build_generate_config, is_rate_limited
from services.tool_runner import run_with_tools

logger = logging.getLogger("cambo.providers.gemini")

# Some models (esp. preview/high-demand/reasoning ones) can hang indefinitely instead of
# erroring out. Bound every per-model attempt so a stuck model fails over to
# the next candidate rather than blocking the request forever.
MODEL_TIMEOUT_SECONDS = 45.0

_is_rate_limited = is_rate_limited


def _response_diagnostics(resp: Any) -> tuple[Any, Any]:
    """Extract (finish_reason, block_reason) from a GenerateContentResponse or stream chunk."""
    cands = getattr(resp, "candidates", None) or []
    finish_reason = getattr(cands[0], "finish_reason", None) if cands else None
    pf = getattr(resp, "prompt_feedback", None)
    block_reason = getattr(pf, "block_reason", None) if pf else None
    return finish_reason, block_reason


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
        self._model = model or getattr(settings, "gemini_model", DEFAULT_GEMINI_MODEL) or DEFAULT_GEMINI_MODEL

    def _candidate_models(self, has_images: bool, mode: str = "chat") -> List[str]:
        # Images, and the tutor's lessons (written once, then kept for every learner), need the
        # strongest fallbacks; chat falls back to the light models first, which have more free quota.
        if has_images or mode == "learn":
            models = [self._model, "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemma-4-31b-it"]
        else:
            models = [self._model, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemma-4-31b-it", "gemini-3.6-flash", "gemini-3.8-flash"]
        return list(dict.fromkeys(models))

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
        unique_models = self._candidate_models(bool(image_data), mode)

        # Free-tier quotas are per Google project AND per model: when the preferred model is used
        # up, the same key can still answer with another one. So try the preferred model on every
        # key first, then the next model on every key, and so on.
        last_err: Optional[BaseException] = None
        keys = self._keys()
        if use_tools:
            for ki, key in enumerate(keys):
                try:
                    return await run_with_tools(
                        client=self._get_client(key),
                        model=self._model,
                        system_instruction=system_instruction,
                        contents=contents,
                    )
                except Exception as e:
                    last_err = e
                    if not _is_rate_limited(e):
                        raise
                    logger.warning("Gemini key #%d rate-limited (with tools), trying the next", ki + 1)
            # Every key is out of quota for the tool model: answer without tools from the fallbacks.
        for m in unique_models:
            config = build_generate_config(
                m,
                system_instruction=system_instruction,
                temperature=temp,
                max_output_tokens=settings.gemini_max_tokens,
                # Lessons are long and written once (then kept): thinking little gets the text started sooner.
                thinking_level="low" if mode == "learn" else None,
            )
            for ki, key in enumerate(keys):
                try:
                    resp = await asyncio.wait_for(
                        self._get_client(key).aio.models.generate_content(
                            model=m,
                            contents=contents,
                            config=config,
                        ),
                        timeout=MODEL_TIMEOUT_SECONDS,
                    )

                    answer = resp.text or ""
                    if not answer.strip():
                        fin, blk = _response_diagnostics(resp)
                        last_err = RuntimeError(f"Empty response from {m} (finish={fin}, block={blk})")
                        logger.warning(
                            "Model %s returned empty output on key #%d (finish=%s, block=%s), trying the next model",
                            m, ki + 1, fin, blk,
                        )
                        break

                    tokens = None
                    if resp.usage_metadata and resp.usage_metadata.total_token_count:
                        tokens = resp.usage_metadata.total_token_count

                    return {
                        "answer": answer,
                        "model": m,
                        "tokens_used": tokens,
                        "tool_calls": [],
                        "citations": [],
                    }
                except asyncio.TimeoutError as e:
                    last_err = e
                    logger.warning("Model %s timed out after %ss, trying the next model", m, MODEL_TIMEOUT_SECONDS)
                    break  # slow model, not a quota: another key won't help
                except Exception as e:
                    last_err = e
                    if not _is_rate_limited(e):
                        raise e
                    logger.warning("Model %s unavailable on key #%d, trying the next: %s", m, ki + 1, e)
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
        unique_models = self._candidate_models(bool(image_data), mode)

        # The preferred model on every key first, then the next model (quotas are per project and
        # per model; see ask()).
        success = False
        last_err: Optional[BaseException] = None
        keys = self._keys()
        for m in unique_models:
            config = build_generate_config(
                m,
                system_instruction=system_instruction,
                temperature=temp,
                max_output_tokens=settings.gemini_max_tokens,
                # Lessons are long and written once (then kept): thinking little gets the text started sooner.
                thinking_level="low" if mode == "learn" else None,
            )
            for ki, key in enumerate(keys):
                got_any_chunk = False
                try:
                    response_stream = await asyncio.wait_for(
                        self._get_client(key).aio.models.generate_content_stream(
                            model=m,
                            contents=contents,
                            config=config,
                        ),
                        timeout=MODEL_TIMEOUT_SECONDS,
                    )

                    last_finish = None
                    block_reason = None
                    async for chunk in _iter_with_timeout(response_stream, MODEL_TIMEOUT_SECONDS):
                        fin, blk = _response_diagnostics(chunk)
                        if fin is not None:
                            last_finish = fin
                        if blk is not None:
                            block_reason = blk
                        if chunk.text:
                            got_any_chunk = True
                            yield chunk.text
                    if got_any_chunk:
                        success = True
                        break
                    last_err = RuntimeError(f"Empty stream from {m} (finish={last_finish}, block={block_reason})")
                    logger.warning(
                        "Stream model %s returned empty output on key #%d (finish=%s, block=%s), trying the next model",
                        m, ki + 1, last_finish, block_reason,
                    )
                    break
                except asyncio.TimeoutError as e:
                    last_err = e
                    if got_any_chunk:
                        # Already streamed partial content to the client; treat as done
                        # rather than retrying (which would duplicate/confuse output).
                        success = True
                        break
                    logger.warning("Stream model %s timed out after %ss with no output, trying the next model", m, MODEL_TIMEOUT_SECONDS)
                    break  # slow model, not a quota: another key won't help
                except Exception as e:
                    last_err = e
                    if got_any_chunk:
                        # Partial output already sent; don't retry (would duplicate).
                        success = True
                        break
                    if not _is_rate_limited(e):
                        raise e
                    logger.warning("Stream model %s unavailable on key #%d, trying the next: %s", m, ki + 1, e)
            if success:
                break

        if not success and last_err:
            raise last_err
