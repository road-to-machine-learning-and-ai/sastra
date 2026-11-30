import pytest
from prompts.builder import prompt_builder
from prompts.cultural_rules import enrich_cultural_prompt, KHMER_CULTURAL_PRESETS
from providers.factory import provider_factory
from providers.base import BaseProvider
from services.chat_service import chat_service
from services.image_service import image_service


def test_prompt_builder():
    chat_prompt = prompt_builder.get_system_prompt("chat")
    assert "Sastra AI" in chat_prompt and "SASTRA AI" not in chat_prompt  # one name everywhere
    assert "Cambodia" in chat_prompt

    code_prompt = prompt_builder.get_system_prompt("code")
    assert "Code" in code_prompt or "វិស្វកម្មកូដ" in code_prompt

    rag_prompt = prompt_builder.get_system_prompt("chat", rag_context="Angkor Wat history chunk")
    assert "Angkor Wat history chunk" in rag_prompt
    assert "DOCUMENT CONTEXT" in rag_prompt


def test_cultural_prompt_enrichment():
    enriched_dress = enrich_cultural_prompt("នារីខ្មែរស្លៀកសម្លៀកបំពាក់ប្រពៃណី")
    assert "Sampot Hol" in enriched_dress
    assert "masterpiece" in enriched_dress

    enriched_sunset = enrich_cultural_prompt("sunset at angkor wat")
    assert "Angkor Wat" in enriched_sunset
    assert "photorealistic" in enriched_sunset


def test_provider_factory():
    gemini_prov = provider_factory.get("gemini")
    assert gemini_prov.name == "gemini"
    assert isinstance(gemini_prov, BaseProvider)

    ollama_prov = provider_factory.get("ollama")
    assert ollama_prov.name == "ollama"

    cloud_prov = provider_factory.get("ollama-cloud")
    assert cloud_prov.name == "ollama-cloud"


def test_chat_service_intent_classification():
    assert chat_service.is_image_query("សូមបង្កើតរូបភាពប្រាសាទអង្គរវត្ត") is True
    assert chat_service.is_image_query("generate an image of a traditional khmer market") is True
    assert chat_service.is_image_query("តើថ្ងៃនេះអាកាសធាតុយ៉ាងម៉េច?") is False

    assert chat_service.is_doc_query("generate a pdf report about fintech in Cambodia") is True
    assert chat_service.is_doc_query("បង្កើតឯកសាររបាយការណ៍បច្ចេកវិទ្យា") is True
    assert chat_service.is_doc_query("សួស្តី") is False

    assert chat_service.is_creator_query("Who is Mr.Phoun?") is True
    assert chat_service.is_creator_query("Who created you?") is True
    assert chat_service.is_creator_query("What is React?") is False

    assert chat_service.is_ocr_query("សូមជួយស្រង់អក្សរពីរូបនេះ") is True
    assert chat_service.is_ocr_query("can you transcribe this palm leaf manuscript?") is True
    assert chat_service.is_ocr_query("OCR this document", image_data=["data:image/png;base64,abc"]) is True
    assert chat_service.is_ocr_query("តើថ្ងៃនេះអាកាសធាតុយ៉ាងម៉េច?") is False



@pytest.mark.asyncio
async def test_image_generation_pipeline(monkeypatch):
    # Mock urllib urlopen so unit test is instant and deterministic
    from unittest.mock import MagicMock
    import io

    class MockResp:
        def read(self):
            return b"fake_png_binary_data"
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass

    monkeypatch.setattr("urllib.request.urlopen", lambda req, timeout: MockResp())
    res = await image_service.generate_image("A beautiful Angkor Wat at sunset")
    assert res.get("success") is True
    assert "/generated/" in res.get("url", "")
    assert res.get("markdown") is not None


def test_speech_acronym_and_honorific_normalization():
    from routes.chat import _normalize_speech_text

    # Khmer text (read by a Khmer voice) gets Khmer readings of English titles and acronyms.
    # 1. Honorific pronouns
    t1 = _normalize_speech_text("សួស្តី Mr. Phoun និង Ms. Sreymom ស្វាគមន៍ Dr. Sokha")
    assert "លោក" in t1
    assert "កញ្ញា" in t1
    assert "លោកបណ្ឌិត" in t1

    # 2. Uppercase acronyms read letter by letter
    t2 = _normalize_speech_text("ប្រជុំនៅ PNC និង SKAI ជាមួយធនាគារ ABA")
    assert "ភី អិន ស៊ី" in t2
    assert "អេស ខេ អេ អាយ" in t2
    assert "អេ ប៊ី អេ" in t2

    # 3. Other uppercase abbreviations
    t3 = _normalize_speech_text("RUPP និង ITC សហការជាមួយ EDC និង CADT")
    assert "អ័រ យូ ភី ភី" in t3
    assert "អាយ ធី ស៊ី" in t3
    assert "អ៊ី ឌី ស៊ី" in t3
    assert "ស៊ី អេ ឌី ធី" in t3


def test_english_speech_is_left_in_english():
    from routes.chat import _normalize_speech_text

    # An English voice reads this, so it must not be Khmerised.
    text = _normalize_speech_text("Hello Mr. Phoun, please send the PDF to Dr. Sokha")
    assert text == "Hello Mr. Phoun, please send the PDF to Dr. Sokha."
    assert not any("\u1780" <= c <= "\u17ff" for c in text)


def test_speech_pauses_at_headings_list_items_and_paragraphs():
    from routes.chat import _normalize_speech_text

    khmer = _normalize_speech_text("## ប្រវត្តិ\n- ចំណុចទីមួយ\n- ចំណុចទីពីរ។\n\nបញ្ចប់")
    assert khmer == "ប្រវត្តិ។ ចំណុចទីមួយ។ ចំណុចទីពីរ។ បញ្ចប់។"

    english = _normalize_speech_text("# Early life\nHe grew up in the north\n1. **Indrapura:** first capital\n2. Hariharalaya")
    assert english == "Early life. He grew up in the north. Indrapura: first capital. Hariharalaya."

    chinese = _normalize_speech_text("## 历史\n吴哥窟")
    assert chinese == "历史。 吴哥窟。"


def test_tts_voice_matches_the_text_language_and_keeps_personas_subtle():
    import re
    from routes.chat import TTS_VOICE_PROFILES, _tts_voice

    # The persona picks gender and prosody; the script picks the voice.
    assert _tts_voice("grandpa-kong", "សួស្តី")[0] == "km-KH-PisethNeural"
    assert _tts_voice("grandpa-kong", "Hello there") == ("en-US-AndrewMultilingualNeural", "-10%", "-8Hz")
    assert _tts_voice("teacher-bopha", "Hello")[0] == "en-US-AvaMultilingualNeural"
    assert _tts_voice("teacher-bopha", "你好")[0] == "zh-CN-XiaoxiaoNeural"
    assert _tts_voice("en-US-AvaNeural", "សួស្តី")[0] == "km-KH-SreymomNeural"
    assert _tts_voice(None, "Hi")[0] == "en-US-AndrewMultilingualNeural"
    assert _tts_voice("fr-FR-RemyMultilingualNeural", "Bonjour") == ("fr-FR-RemyMultilingualNeural", "+0%", "+0Hz")

    # Big pitch/rate shifts make a neural voice sound processed; every persona stays subtle.
    for name, profile in TTS_VOICE_PROFILES.items():
        pitch = abs(int(re.fullmatch(r"[+-]\d+Hz", profile["pitch"]).group(0)[:-2]))
        rate = abs(int(re.fullmatch(r"[+-]\d+%", profile["rate"]).group(0)[:-1]))
        limit = 12 if "Sreymom" in profile["base"] or "Ava" in profile["base"] else 8
        assert pitch <= limit, name
        assert rate <= 10, name


def test_auto_reply_language_matches_the_user_and_keeps_khmer_rules():
    from prompts.builder import prompt_builder
    prompt = prompt_builder.get_system_prompt("chat", response_language="auto")
    assert "MATCH THE USER" in prompt
    assert "STRICTLY ENGLISH" not in prompt and "LANGUAGE IS KHMER" not in prompt
    assert "KHMER LANGUAGE LINGUISTIC MASTERY" in prompt  # applies when the reply is Khmer
    assert prompt_builder.wrap_user_message("hello", response_language="auto") == "hello"


def test_fixed_reply_language_still_forced():
    from prompts.builder import prompt_builder
    assert "STRICTLY ENGLISH" in prompt_builder.get_system_prompt("chat", response_language="en")
    assert prompt_builder.wrap_user_message("សួស្តី", response_language="en").startswith("[Output Language Requirement: English")


def test_auto_reply_language_is_resolved_from_the_message():
    from prompts.builder import resolve_reply_language as r
    assert r("what can you do for me?", "auto") == "en"
    assert r("តើអ្នកអាចជួយអ្វីខ្លះ?", "auto") == "km"
    assert r("សួស្តី, how are you? តើអ្នកសុខសប្បាយទេ", "auto") == "km"  # mostly Khmer
    assert r("你能帮我做什么？", "auto") == "zh"
    assert r("Bonjour, que peux-tu faire pour moi ?", "auto") == "fr"
    assert r("", "auto") == "km"
    assert r("what can you do?", "km") == "km"  # a fixed choice is kept


def test_the_assistant_describes_itself_truthfully():
    prompt = prompt_builder.get_system_prompt("chat", response_language="km")
    assert "It was not specially trained on Khmer" in prompt and "It has no dictionary database" in prompt
    assert "never quote accuracy figures" in prompt and "never say other products can't do something" in prompt
    assert "world's most advanced" not in prompt
    # No literal "បាទ/ចាស" to copy, and letter closings stay in letters.
    assert "Use appropriate Khmer honorifics" not in prompt
    assert "chat replies don't end with a letter closing" in prompt.lower()
