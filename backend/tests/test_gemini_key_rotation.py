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


def _provider_with(monkeypatch, keys, behaviour):
    """A provider whose client calls `behaviour(key, model)`: return text or raise."""
    from config import settings
    monkeypatch.setattr(settings, "gemini_api_key", keys[0])
    monkeypatch.setattr(settings, "gemini_api_keys", ",".join(keys[1:]))
    prov = GeminiProvider()
    calls = []

    class _Resp:
        def __init__(self, text):
            self.text = text
            self.usage_metadata = None

    def fake_get_client(api_key=None):
        class _Models:
            async def generate_content(self, model, contents, config):
                calls.append((api_key, model))
                return _Resp(behaviour(api_key, model))

            async def generate_content_stream(self, model, contents, config):
                calls.append((api_key, model))
                text = behaviour(api_key, model)

                async def gen():
                    yield _Resp(text)

                return gen()

        class _Client:
            aio = type("Aio", (), {"models": _Models()})()

        return _Client()

    monkeypatch.setattr(prov, "_get_client", fake_get_client)
    return prov, calls


def test_a_used_up_model_falls_back_to_another_model_on_the_same_keys(monkeypatch):
    """Daily free quotas are per model: every key out of quota for the preferred model must not
    end the conversation while another model still has quota."""
    def behaviour(key, model):
        if model == "gemini-3.5-flash-lite":
            raise Exception("429 RESOURCE_EXHAUSTED: quota for gemini-3.5-flash-lite")
        return f"{model} via {key}"

    prov, calls = _provider_with(monkeypatch, ["key1", "key2", "key3"], behaviour)
    prov._model = "gemini-3.5-flash-lite"
    result = asyncio.run(prov.ask("hi"))
    # The preferred model was tried on every key before falling back to the next model.
    assert calls[:3] == [("key1", "gemini-3.5-flash-lite"), ("key2", "gemini-3.5-flash-lite"), ("key3", "gemini-3.5-flash-lite")]
    assert result["answer"] == "gemini-3.1-flash-lite via key1" and result["model"] == "gemini-3.1-flash-lite"

    prov, calls = _provider_with(monkeypatch, ["key1", "key2"], behaviour)
    prov._model = "gemini-3.5-flash-lite"

    async def collect():
        return "".join([c async for c in prov.ask_stream("hi")])

    assert asyncio.run(collect()) == "gemini-3.1-flash-lite via key1"


def test_the_preferred_model_is_kept_while_any_key_has_quota(monkeypatch):
    def behaviour(key, model):
        if key == "key1":
            raise Exception("429 RESOURCE_EXHAUSTED")
        return f"{model} via {key}"

    prov, calls = _provider_with(monkeypatch, ["key1", "key2"], behaviour)
    prov._model = "gemini-3.5-flash-lite"
    assert asyncio.run(prov.ask("hi"))["answer"] == "gemini-3.5-flash-lite via key2"


def test_hydrogen_is_default_and_uses_gemini4_config(monkeypatch):
    from google.genai import types
    from config import settings
    from providers.factory import provider_factory
    from services.gemini_config import build_generate_config

    assert settings.gemini_model == "gemini-4-hydrogen"
    assert settings.gemini_max_tokens >= 32768
    assert not hasattr(settings, "gemini_thinking_budget")

    cfg = build_generate_config("gemini-4-hydrogen", temperature=0.3, max_output_tokens=2048)
    assert cfg.temperature is None
    assert cfg.max_output_tokens == 32768
    assert cfg.thinking_config is not None
    assert cfg.thinking_config.thinking_budget is None
    assert cfg.thinking_config.thinking_level == types.ThinkingLevel.MEDIUM

    # "minimal" is rejected by Gemini 4 Hydrogen, so it maps safely to LOW.
    cfg_min = build_generate_config("gemini-4-hydrogen", thinking_level="minimal")
    assert cfg_min.thinking_config.thinking_level == types.ThinkingLevel.LOW

    # Non-Gemini-4 fallbacks keep temperature and omit thinking_config.
    cfg_fb = build_generate_config("gemini-3.5-flash-lite", temperature=0.3, max_output_tokens=2048)
    assert cfg_fb.temperature == 0.3
    assert cfg_fb.max_output_tokens == 2048
    assert cfg_fb.thinking_config is None

    discovered = asyncio.run(provider_factory.discover_all_models())
    gemini_entry = next(m for m in discovered if m["id"] == "gemini")
    assert gemini_entry["model"] == "gemini-4-hydrogen"
    assert gemini_entry["name"] == "Google Gemini 4 Hydrogen"


def test_hydrogen_fallback_adapts_config_per_model(monkeypatch):
    from config import settings
    monkeypatch.setattr(settings, "gemini_api_key", "key1")
    monkeypatch.setattr(settings, "gemini_api_keys", "")
    monkeypatch.setattr(settings, "gemini_model", "gemini-4-hydrogen")

    prov = GeminiProvider()
    seen = []

    class _Resp:
        def __init__(self, text):
            self.text = text
            self.usage_metadata = None

    class _Models:
        async def generate_content(self, model, contents, config):
            seen.append((model, config))
            if model == "gemini-4-hydrogen":
                raise Exception("503 high demand")
            return _Resp(f"ok from {model}")

    class _Client:
        aio = type("Aio", (), {"models": _Models()})()

    monkeypatch.setattr(prov, "_get_client", lambda api_key=None: _Client())

    result = asyncio.run(prov.ask("hi"))
    assert result["model"] == "gemini-3.5-flash-lite"
    assert seen[0][0] == "gemini-4-hydrogen"
    assert seen[0][1].temperature is None
    assert seen[0][1].thinking_config.thinking_budget is None
    assert seen[1][0] == "gemini-3.5-flash-lite"
    assert seen[1][1].temperature == settings.gemini_temperature
    assert seen[1][1].thinking_config is None

    # Image requests also try Hydrogen first now.
    seen.clear()
    res_img = asyncio.run(prov.ask("read this", image_data=["ZmFrZQ=="]))
    assert seen[0][0] == "gemini-4-hydrogen"
    assert res_img["model"] == "gemini-3.8-flash"


def test_empty_stream_or_answer_falls_back_to_next_model(monkeypatch):
    def behaviour(key, model):
        if model == "gemini-4-hydrogen":
            return ""
        return f"{model} answered"

    prov, calls = _provider_with(monkeypatch, ["key1", "key2"], behaviour)
    prov._model = "gemini-4-hydrogen"

    async def collect():
        return "".join([c async for c in prov.ask_stream("hi")])

    assert asyncio.run(collect()) == "gemini-3.5-flash-lite answered"
    # Empty output moves directly to the next fallback model rather than burning extra keys.
    assert [m for _, m in calls] == ["gemini-4-hydrogen", "gemini-3.5-flash-lite"]

    calls.clear()
    res = asyncio.run(prov.ask("hi"))
    assert res["answer"] == "gemini-3.5-flash-lite answered"
    assert res["model"] == "gemini-3.5-flash-lite"


def test_chat_stream_reports_error_instead_of_saving_empty_turn(monkeypatch):
    import json
    from models.schemas import ChatRequest
    from routes import chat as chat_routes
    from services.telemetry_service import telemetry_service

    saved = []

    async def empty_stream(*_args, **_kwargs):
        if False:
            yield ""

    async def fake_history(*_args):
        return []

    async def fake_record(**kwargs):
        saved.append(kwargs)

    async def fake_workspace(*_args, **_kwargs):
        return chat_routes.WorkspaceContext("")

    monkeypatch.setattr(chat_routes.provider_manager, "ask_stream", empty_stream)
    monkeypatch.setattr(chat_routes.user_chat_store, "session_history", fake_history)
    monkeypatch.setattr(chat_routes.user_chat_store, "record_turn", fake_record)
    monkeypatch.setattr(chat_routes, "_workspace_context", fake_workspace)
    monkeypatch.setattr(chat_routes, "_visible_doc_ids", lambda _ids, _user: [])
    monkeypatch.setattr(telemetry_service, "record_activity", lambda **_kwargs: None)

    user = {"id": "u1", "email": "empty@example.com", "role": "member"}

    async def run():
        resp = await chat_routes.chat_stream(ChatRequest(message="hi"), user)
        chunks = [c async for c in resp.body_iterator]
        return [json.loads(line[6:]) for line in "".join(chunks).splitlines() if line.startswith("data: ")]

    events = asyncio.run(run())
    assert any("error" in e for e in events)
    assert not any(e.get("done") for e in events)
    assert saved == []


def test_lessons_ask_gemini_4_to_think_little(monkeypatch):
    from google.genai import types

    seen = []
    prov, _ = _provider_with(monkeypatch, ["key1"], lambda key, model: "ok")
    prov._model = "gemini-4-hydrogen"
    original = prov._get_client

    def spy(api_key=None):
        client = original(api_key)
        real = client.aio.models.generate_content_stream

        async def stream(model, contents, config):
            seen.append((model, config.thinking_config))
            return await real(model=model, contents=contents, config=config)

        client.aio.models.generate_content_stream = stream
        return client

    monkeypatch.setattr(prov, "_get_client", spy)

    async def collect(mode):
        return "".join([c async for c in prov.ask_stream("hi", mode=mode)])

    asyncio.run(collect("learn"))
    asyncio.run(collect("chat"))
    assert seen[0][1].thinking_level == types.ThinkingLevel.LOW
    assert seen[1][1].thinking_level != types.ThinkingLevel.LOW  # chat keeps GEMINI_THINKING_LEVEL


def test_lessons_fall_back_to_the_strongest_models_first():
    from providers.gemini_provider import GeminiProvider

    prov = GeminiProvider(api_key="k", model="gemini-4-hydrogen")
    assert prov._candidate_models(False, "learn")[:3] == ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.6-flash"]
    assert prov._candidate_models(False)[1] == "gemini-3.5-flash-lite"  # chat: the light models, with more quota
