"""Follow-ups about the previous answer stay on the conversation's topic."""
import asyncio

import pytest

from services.chat_service import ChatService, chat_service
from services.user_chat_store import user_chat_store

# What the chat's quick actions send (frontend/src/features/suggestions/catalog.ts), in each language.
FOLLOW_UPS = [
    "សូមពន្យល់ចម្លើយមុនរបស់អ្នកអំពី អាំងតេក្រាល ឱ្យបានលម្អិតបន្ថែម។",
    "សូមសង្ខេបចម្លើយមុនរបស់អ្នកជាចំណុចសំខាន់ៗ។",
    "Explain your previous answer about integrals in more detail.",
    "Put the main information from your previous answer into a table.",
    "Expliquez votre réponse précédente sur les intégrales plus en détail.",
    "请更详细地解释你上一个关于积分的回答。",
]


@pytest.mark.parametrize("message", FOLLOW_UPS)
def test_follow_ups_are_answered_from_the_conversation_not_a_web_search(monkeypatch, message):
    searched = []
    monkeypatch.setattr(chat_service, "build_grounding_context", lambda m: searched.append(m) or "WEB RESULTS")

    async def no_news(*_a, **_k):
        return ""

    monkeypatch.setattr(chat_service, "build_news_context", no_news)
    context = asyncio.run(chat_service._add_live_context(message, "", "chat"))
    assert searched == [] and "WEB RESULTS" not in context


def test_other_questions_and_find_sources_still_search(monkeypatch):
    searched = []
    monkeypatch.setattr(chat_service, "build_grounding_context", lambda m: searched.append(m) or "WEB RESULTS")

    async def no_news(*_a, **_k):
        return ""

    monkeypatch.setattr(chat_service, "build_news_context", no_news)
    for message in (
        "Tell me about Angkor Wat",
        "Find reliable sources on the web about integrals that support your previous answer, with links.",
        "សូមស្វែងរកលើអ៊ីនធឺណិតនូវប្រភពដែលគួរឱ្យទុកចិត្តអំពី អាំងតេក្រាល ដែលគាំទ្រចម្លើយមុនរបស់អ្នក ព្រមទាំងតំណភ្ជាប់។",
    ):
        assert "WEB RESULTS" in asyncio.run(chat_service._add_live_context(message, "", "chat"))
    assert len(searched) == 3


def test_search_results_are_only_used_when_relevant(monkeypatch):
    import services.tools as tools

    monkeypatch.setattr(tools, "cambodia_directory_search", lambda q: "No matching entries")
    monkeypatch.setattr(tools, "cambodia_knowledge_lookup", lambda q: "No specific encyclopedia entry")
    monkeypatch.setattr(tools, "web_search", lambda q, max_results=4: "1. [A housing notice](https://x.example)")
    grounding = ChatService.build_grounding_context("Tell me about integrals")
    assert "ignore results that are off-topic" in grounding


@pytest.mark.parametrize("message", [
    "សូមស្រង់អត្ថបទទាំងអស់ពីរូបភាព ឬឯកសារដែលខ្ញុំបានភ្ជាប់។",
    "Extract all the text from the images or documents I attached.",
    "សូមអានអក្សរក្នុងរូបភាពនេះ",
])
def test_reading_an_image_is_never_making_one(message):
    assert ChatService.is_image_query(message, ["data:image/png;base64,AAAA"]) is False
    assert ChatService.is_ocr_query(message, ["data:image/png;base64,AAAA"]) is True


@pytest.mark.parametrize("message", [
    "សូមពន្យល់រូបមន្តនេះ",  # please explain this formula
    "សូមបង្កើតសំណួរសាកល្បងអំពីរូបវិទ្យា",  # make a physics quiz
    "សូមពន្យល់ចម្លើយមុនរបស់អ្នកអំពី រូបមន្តអាំងតេក្រាល ឱ្យបានលម្អិតបន្ថែម។",  # a quick action about formulas
    "តើរូបិយប័ណ្ណខ្មែរមានឈ្មោះអ្វី? សូមប្រាប់ខ្ញុំ",  # currency
])
def test_words_containing_picture_arent_image_requests(message):
    assert ChatService.is_image_query(message) is False


@pytest.mark.parametrize("message, with_picture", [
    # Asking about an artwork in a picture the user sent, and the follow-up questions about it.
    ("សូមពន្យល់ចម្លើយមុនរបស់អ្នកអំពី ស្នាដៃគូររូបសមីការគណិតវិទ្យា លោក Maxim Yambor ឱ្យបានលម្អិតបន្ថែម។", False),
    ("តើលោក Maxim Yambor ប្រើប្រាស់សមីការគណិតវិទ្យាអ្វីខ្លះក្នុងការគូររូប?", False),
    ("What equations did Maxim Yambor use to draw the picture?", False),
    ("Explain your previous answer about the drawing in more detail.", False),
    ("what images can you generate?", False),
    ("What is in the picture of my notes?", True),
    ("សូមពន្យល់រូបភាពនេះ", True),
    ("សូមពន្យល់បន្ថែមអំពីរូបភាពនេះ", True),
    ("តើរូបភាពនេះមានអ្វីខ្លះ?", True),
    ("Describe this photo", True),
    ("សូមកែអក្ខរាវិរុទ្ធក្នុងរូបភាពនេះ", True),
])
def test_talking_about_a_picture_isnt_asking_for_one(message, with_picture):
    assert ChatService.is_image_query(message, ["data:image/png;base64,AAAA"] if with_picture else None) is False


@pytest.mark.parametrize("message, with_picture", [
    ("សូមបង្កើតរូបភាពប្រាសាទអង្គរវត្ត", False),
    ("សូមផ្ញើរូបភាពប្រាសាទអង្គរវត្ត", False),
    ("គូររូបដំរីមួយ", False),
    ("តើអ្នកអាចគូររូបឆ្មាមួយឱ្យខ្ញុំបានទេ?", False),
    ("តើអ្នកអាចបង្កើតរូបភាពប្រាសាទបាយ័នបានទេ?", False),
    ("generate an image of a traditional khmer market", False),
    ("generate an image showing how rice is planted in Cambodia", False),
    ("Draw a cat wearing a krama", False),
    ("make this photo black and white", True),
    ("ដាក់មួកលើគាត់", True),
    ("កែរូបនេះឱ្យទៅជាគំនូរ", True),
])
def test_making_an_image_still_works(message, with_picture):
    assert ChatService.is_image_query(message, ["data:image/png;base64,AAAA"] if with_picture else None) is True


def test_an_image_sent_without_words_isnt_an_empty_message_in_the_context(db):
    asyncio.run(user_chat_store.record_turn(
        user_email="reader@example.com", user_message="", ai_response="Extracted text: ∫ dx/cos²x",
        session_id="s1", images=["data:image/png;base64,AAAA"],
    ))
    history = asyncio.run(user_chat_store.session_history("s1", "reader@example.com"))
    assert history[0] == {"role": "user", "content": "[The user sent an image]"}
