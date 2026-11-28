"""Tests for Gemini API key rotation on rate limits."""
import asyncio

from providers.gemini_provider import GeminiProvider, _is_rate_limited


def test_is_rate_limited_detects_markers():
    assert _is_rate_limited(Exception("429 Too Many Requests"))
    assert _is_rate_limited(Exception("RESOURCE_EXHAUSTED: quota exceeded"))
    assert _is_rate_limited(Exception("503 Service Unavailable"))
    assert not _is_rate_limited(Exception("invalid api key"))
    assert not _is_rate_limited(Exception("some other error"))


def test_keys_returns_primary_then_extras(monkeypatch):
    from config import settings
    monkeypatch.setattr(settings, "gemini_api_key", "key1")
    monkeypatch.setattr(settings, "gemini_api_keys", "key2, key3, key1")
    prov = GeminiProvider()
    assert prov._keys() == ["key1", "key2", "key3"]


def test_ask_rotates_to_next_key_on_rate_limit(monkeypatch):
    from config import settings
    monkeypatch.setattr(settings, "gemini_api_key", "key1")
    monkeypatch.setattr(settings, "gemini_api_keys", "key2")
    monkeypatch.setattr(settings, "gemini_temperature", 0.1)
    monkeypatch.setattr(settings, "gemini_max_tokens", 100)

    prov = GeminiProvider()
    used_keys = []

    class _Resp:
        text = "hello from key2"
        usage_metadata = None

    class _Models:
        async def generate_content(self, model, contents, config):
            # Fail for the first key, succeed for the second.
            key = used_keys[-1]
            if key == "key1":
                raise Exception("429 rate limit exceeded")
            return _Resp()

    class _Aio:
        models = _Models()

    class _Client:
        def __init__(self, api_key):
            self.api_key = api_key
            self.aio = _Aio()

    def fake_get_client(api_key=None):
        used_keys.append(api_key)
        return _Client(api_key)

    monkeypatch.setattr(prov, "_get_client", fake_get_client)

    result = asyncio.run(prov.ask("hi"))
    assert result["answer"] == "hello from key2"
    assert used_keys[0] == "key1" and used_keys[-1] == "key2"