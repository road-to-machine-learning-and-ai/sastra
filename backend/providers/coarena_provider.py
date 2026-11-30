"""Coarena OpenAI-compatible chat provider."""

import json
from typing import Any, AsyncGenerator, Dict, List, Optional

import httpx

from config import settings
from prompts.builder import prompt_builder
from providers.base import BaseProvider


class CoarenaProvider(BaseProvider):
    @property
    def name(self) -> str:
        return "coarena"

    @property
    def default_model(self) -> str:
        return settings.coarena_model

    def _messages(self, message: str, history: Optional[List[Dict[str, Any]]], mode: str,
                  image_data: Optional[List[str]], image_urls: Optional[List[str]],
                  rag_context: Optional[str], response_language: Optional[str]) -> List[Dict[str, Any]]:
        messages: List[Dict[str, Any]] = [{"role": "system", "content": prompt_builder.get_system_prompt(
            mode=mode, rag_context=rag_context, response_language=response_language)}]
        for turn in (history or [])[-10:]:
            role = turn.get("role")
            if role in ("user", "assistant"):
                messages.append({"role": role, "content": turn.get("content", "")})
        content = prompt_builder.wrap_user_message(message, response_language=response_language)
        images = list(image_data or []) + list(image_urls or [])
        if images:
            parts: List[Dict[str, Any]] = [{"type": "text", "text": content}]
            for item in images:
                url = item if item.startswith(("data:", "http://", "https://")) else f"data:image/png;base64,{item}"
                parts.append({"type": "image_url", "image_url": {"url": url}})
            messages.append({"role": "user", "content": parts})
        else:
            messages.append({"role": "user", "content": content})
        return messages

    def _headers(self) -> Dict[str, str]:
        if not settings.coarena_api_key:
            raise RuntimeError("COARENA_API_KEY is required for the Coarena provider")
        return {"Authorization": f"Bearer {settings.coarena_api_key}"}

    async def ask(self, message: str, history: Optional[List[Dict[str, Any]]] = None,
                  mode: str = "chat", image_data: Optional[List[str]] = None,
                  image_urls: Optional[List[str]] = None, rag_context: Optional[str] = None,
                  use_tools: bool = False, response_language: Optional[str] = "km") -> Dict[str, Any]:
        payload = {"model": self.default_model, "messages": self._messages(
            message, history, mode, image_data, image_urls, rag_context, response_language), "stream": False}
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(f"{settings.coarena_base_url.rstrip('/')}/chat/completions",
                                         headers=self._headers(), json=payload)
            response.raise_for_status()
            data = response.json()
        return {"answer": data["choices"][0]["message"].get("content") or "",
                "model": data.get("model", self.default_model),
                "tokens_used": data.get("usage", {}).get("total_tokens"),
                "tool_calls": [], "citations": []}

    async def ask_stream(self, message: str, history: Optional[List[Dict[str, Any]]] = None,
                         mode: str = "chat", image_data: Optional[List[str]] = None,
                         image_urls: Optional[List[str]] = None, rag_context: Optional[str] = None,
                         response_language: Optional[str] = "km") -> AsyncGenerator[str, None]:
        payload = {"model": self.default_model, "messages": self._messages(
            message, history, mode, image_data, image_urls, rag_context, response_language), "stream": True}
        async with httpx.AsyncClient(timeout=120.0) as client:
            async with client.stream("POST", f"{settings.coarena_base_url.rstrip('/')}/chat/completions",
                                     headers=self._headers(), json=payload) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line.startswith("data: ") or line == "data: [DONE]":
                        continue
                    chunk = json.loads(line[6:])
                    delta = chunk.get("choices", [{}])[0].get("delta", {}).get("content")
                    if delta:
                        yield delta
