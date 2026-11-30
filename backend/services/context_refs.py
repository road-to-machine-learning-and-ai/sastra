"""What the user mentioned with "@" in the chat box: news stories and lessons, as text for the model.

(Files documents mentioned the same way go through the chat route's own workspace context.)
A story or lesson that can't be found is skipped, so a stale mention never fails the chat.
"""
from datetime import datetime, timezone
from typing import Iterable, NamedTuple

from services import learning, news_store

NEWS_MAX_CHARS = 12_000
LESSON_MAX_CHARS = learning.MAX_LESSON_CONTEXT
TOTAL_MAX_CHARS = 40_000

REFERENCE_GUIDE = (
    "MENTIONED ITEMS — news stories and lessons from Sastra AI that the user picked for this "
    "conversation. Answer questions about them from the text below, and say plainly when something "
    "asked isn't in it. Name a news story's source and date when you use it. They stay attached for "
    "the whole conversation, so a question that isn't about them gets a normal answer, without "
    "mentioning them."
)


class ReferenceContext(NamedTuple):
    text: str = ""
    attached_names: tuple = ()  # items that came with this very message


def _clip(text: str, limit: int) -> str:
    text = text.strip()
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0] + " […]"


async def _news(story_id: str) -> tuple[str, str] | None:
    row = await news_store.get_story(story_id)
    if row is None:
        return None
    published = datetime.fromtimestamp(row.published_at, timezone.utc).strftime("%Y-%m-%d")
    body = row.article_text or row.excerpt or ""
    lines = [f"Source: {row.source} · Published: {published} · Link: {row.url}"]
    lines.append(_clip(body, NEWS_MAX_CHARS) if body.strip() else "(Only the headline is stored for this story.)")
    return row.title, f"### News story: {row.title}\n\n" + "\n\n".join(lines)


async def _lesson(ref_id: str, language: str) -> tuple[str, str] | None:
    major_id, _, topic_id = ref_id.partition("/")
    topic = learning.find_topic(major_id, topic_id) if topic_id else None
    major = learning.major_info(major_id)
    if topic is None or major is None:
        return None
    title = topic.node["km"] if language == "km" else topic.node["en"]
    where = " › ".join(n["en"] for n in topic.path)
    # The lesson in the reply's language, else one already written in another.
    text = None
    for lang in dict.fromkeys([language, *learning.LANGUAGES]):
        text = await learning.lesson_store.get(major_id, topic_id, lang)
        if text:
            break
    body = (
        _clip(text, LESSON_MAX_CHARS)
        if text
        else "(This lesson hasn't been written yet: answer about this topic from your own knowledge, at a learner's level.)"
    )
    return title, f"### Lesson: {title} (roadmap: {where})\n\n{body}"


async def reference_context(refs: Iterable, language: str = "km") -> ReferenceContext:
    """`refs` have `kind` ("news" or "lesson"), `id` and `attached` (came with this message)."""
    parts: list = []
    attached: list = []
    total = 0
    seen = set()
    for ref in sorted(refs, key=lambda r: not r.attached):  # this message's first
        if (ref.kind, ref.id) in seen:
            continue
        seen.add((ref.kind, ref.id))
        found = await (_news(ref.id) if ref.kind == "news" else _lesson(ref.id, language))
        if found is None:
            continue
        name, block = found
        if total + len(block) > TOTAL_MAX_CHARS:
            continue
        total += len(block)
        if ref.attached:
            attached.append(name)
            block = block.replace("### ", "### Attached to the user's latest message — ", 1)
        else:
            block = block.replace("### ", "### Mentioned earlier in this conversation — ", 1)
        parts.append(block)
    if not parts:
        return ReferenceContext()
    lead = ""
    if attached:
        names = ", ".join(f"«{n}»" for n in attached)
        lead = (
            f"THE USER ATTACHED {names} TO THEIR LATEST MESSAGE. That message is about it unless it "
            "plainly asks about something else: a short request such as \"summarise\", \"explain\" or "
            "\"what is this?\" means do it for this item.\n\n"
        )
    return ReferenceContext(lead + REFERENCE_GUIDE + "\n\n" + "\n\n".join(parts), tuple(attached))
