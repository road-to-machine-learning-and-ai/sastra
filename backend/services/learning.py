"""Learning: majors, their roadmaps (assets/learning), and the AI lessons written for each topic.

A roadmap is a tree of topics, read from the server's own files. A lesson is written once per topic
and language, then kept (learning_lessons), so a topic opens at once for the next learner and the
daily model quota goes further. Follow-up questions are answered from the lesson.
"""
import hashlib
import json
import re
import time
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

from sqlalchemy import select

from database.models import LearningLessonDB

LEARNING_DIR = Path(__file__).resolve().parent.parent / "assets" / "learning"
# Bump when the lesson prompt changes enough that kept lessons should be written again.
LESSON_VERSION = "1"
LANGUAGES = {"km": "Khmer", "en": "English", "fr": "French", "zh": "Simplified Chinese"}
MAX_LESSON_CONTEXT = 14_000


@lru_cache(maxsize=1)
def majors() -> List[Dict[str, Any]]:
    return json.loads((LEARNING_DIR / "majors.json").read_text(encoding="utf-8"))


def major_info(major_id: str) -> Optional[Dict[str, Any]]:
    return next((m for m in majors() if m["id"] == major_id), None)


@lru_cache(maxsize=16)
def roadmap(major_id: str) -> Optional[Dict[str, Any]]:
    info = major_info(major_id)
    if not info or not info.get("available"):
        return None
    path = LEARNING_DIR / f"{major_id}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None


@dataclass
class Topic:
    node: Dict[str, Any]
    path: List[Dict[str, Any]]  # from the root to the topic, both included

    @property
    def is_lesson(self) -> bool:
        return not self.node.get("children")


@lru_cache(maxsize=16)
def _index(major_id: str) -> Dict[str, Topic]:
    tree = roadmap(major_id)
    out: Dict[str, Topic] = {}

    def walk(node: Dict[str, Any], path: List[Dict[str, Any]]) -> None:
        here = path + [node]
        out[node["id"]] = Topic(node, here)
        for child in node.get("children", []):
            walk(child, here)

    if tree:
        walk(tree, [])
    return out


def find_topic(major_id: str, topic_id: str) -> Optional[Topic]:
    return _index(major_id).get(topic_id)


def lesson_order(major_id: str) -> List[str]:
    """Every lesson (leaf) in study order."""
    return [tid for tid, t in _index(major_id).items() if t.is_lesson]


def lesson_count(major_id: str) -> int:
    return len(lesson_order(major_id)) if roadmap(major_id) else 0


def _title(node: Dict[str, Any], language: str) -> str:
    return node["km"] if language == "km" else node["en"]


def _khmer_with_english(node: Dict[str, Any]) -> str:
    """The Khmer name, then the English in brackets, unless the Khmer already shows it: the whole English name, or
    a closing gloss the English name contains as words ("ដេរីវេនៃអនុគមន៍បណ្តាក់ (Chain rule)" for "The chain rule")."""
    km, en = node["km"], node["en"]
    gloss = re.search(r"\(([^()]+)\)$", km)
    if en in km or (gloss and re.search(rf"\b{re.escape(gloss.group(1).lower())}s?\b", en.lower())):  # "(User flow)", "User flows"
        return km
    return f"{km} ({en})"


def _upcoming(major_id: str, topic: Topic, language: str) -> List[str]:
    """The next two lessons after this one, in study order (in Khmer, as the map names them)."""
    order = lesson_order(major_id)
    i = order.index(topic.node["id"])
    nodes = [find_topic(major_id, t).node for t in order[i + 1:i + 3]]
    if language == "km":
        return [_khmer_with_english(n) for n in nodes]
    return [n["en"] for n in nodes]


def _khmer_names(topic: Topic) -> str:
    """The map shows the roadmap's Khmer names: a Khmer lesson should call things the same."""
    pairs = [f"{n['en']} = {n['km']}" for n in topic.path[1:] if n["en"] != n["km"]]
    line = f"Title the lesson «{_khmer_with_english(topic.node)}»"
    return line + (" and use the same Khmer terms as the roadmap: " + "; ".join(pairs) if pairs else "") + "."


def lesson_prompt(major_id: str, topic: Topic, language: str) -> str:
    """What the tutor is asked to write for a topic."""
    major = major_info(major_id) or {"en": major_id}
    if major.get("teaching") == "language":
        lines = _english_lesson(major_id, topic, language)
    else:
        lines = _subject_lesson(major_id, major, topic, language)
    if language == "km":
        lines.append(_khmer_names(topic))
    lines.append("Return only the lesson.")
    return "\n".join(lines)


@dataclass(frozen=True)
class SubjectStyle:
    """How a subject's lessons teach, besides explaining step by step."""

    examples: str  # what the sections show
    terms: str  # what stays in English
    accuracy: str  # what never to invent, and what may have changed
    after_last: str  # what to learn after the roadmap's last lesson


DEFAULT_STYLE = SubjectStyle(
    examples="Use a table when comparing things.",
    terms="standard technical terms",
    accuracy="never invent facts, figures, names or sources; if something varies by country or changes over time, say so.",
    after_last="how to keep learning and practising",
)
STYLES = {
    "computer-science": SubjectStyle(
        examples="For programming topics, include short, correct, runnable code with comments (Python unless the topic "
        "is about another language or tool). Use a table when comparing things.",
        terms="standard technical terms, commands and code",
        accuracy="never invent commands, APIs, facts or figures; if something depends on the version, say so.",
        after_last="how to keep practising and build projects",
    ),
    "software-engineering": SubjectStyle(
        examples="Include short, correct, runnable code with comments: Python unless the topic is about another "
        "language or tool (e.g. JavaScript or TypeScript for the web, Dart for Flutter, SQL for databases, YAML for "
        "CI). For design, architecture and teamwork topics, follow a made-up team building an app in Cambodia (say it "
        "is made up), e.g. a food delivery or school app, and show before-and-after code or a simple diagram in text. "
        "Use a table when comparing tools or approaches.",
        terms="standard technical terms, commands, tool names and code",
        accuracy="never invent commands, APIs, library functions, options or figures; if something depends on the "
        "version of a language, framework or tool, say so. For Cambodian payment systems such as KHQR and Bakong, "
        "describe them as you know them and tell the learner to check the official documentation from the National "
        "Bank of Cambodia.",
        after_last="how to keep growing: build and ship real projects, read other people's code and contribute to "
        "open source",
    ),
    "mathematics": SubjectStyle(
        examples="Write every formula in LaTeX: $...$ inline and $$...$$ on its own lines, never inside backticks. "
        "Give at least two fully worked examples, one step per line with a short reason for each step, and check the "
        "answer (e.g. substitute it back). Where a graph or shape helps, describe it and give a small table of "
        "values. Set word problems in everyday Cambodian life (in riel or US dollars), e.g. market prices, a "
        "motorbike loan or a rice harvest.",
        terms="the names of theorems, methods and symbols",
        accuracy="never invent formulas, theorems or figures; state each theorem or formula with its conditions (e.g. "
        "when it only holds for x > 0) and check every calculation. The BacII exam's format and syllabus can change: "
        "describe them as you know them and tell the learner to check the Ministry of Education, Youth and Sport.",
        after_last="how to keep practising: past exam papers, problem books and using maths in another subject",
    ),
    "art-design": SubjectStyle(
        examples="The lesson has no pictures, so describe each visual idea precisely in words: where things sit, "
        "sizes and proportions, and colours with hex codes (e.g. #C8102E). Break every technique into numbered steps "
        "and give hands-on exercises the learner can do with paper and pencil or free tools (e.g. Krita, Inkscape, "
        "GIMP, Blender). Use Cambodian subjects and clients, e.g. a poster for a Phnom Penh café, Angkor temple "
        "details or Kbach patterns. Use a table when comparing tools, styles or movements.",
        terms="standard art and design terms, tool names and shortcuts",
        accuracy="never invent artists, artworks, dates, places, quotes or facts about Khmer heritage; name an artwork "
        "or designer only when you are sure of it, and say when a date or attribution is uncertain. Never add images "
        "or image links. Tools and their menus change between versions: say so when it matters.",
        after_last="how to keep growing: draw every day, build your portfolio and take on real projects",
    ),
    "ai-data-science": SubjectStyle(
        examples="Include short, correct, runnable Python with comments, using the usual libraries (NumPy, pandas, "
        "scikit-learn, PyTorch, Hugging Face), on a small dataset the code makes or loads itself (e.g. one built into "
        "scikit-learn) so it runs as is. Write formulas in LaTeX ($...$ inline, $$...$$ on its own lines) and say what "
        "each symbol means. Use Cambodian examples where they fit, e.g. rice yields, Phnom Penh house prices or Khmer "
        "text. Use a table when comparing models or methods.",
        terms="standard technical terms, library names and code",
        accuracy="never invent library functions, model names, datasets, papers, benchmark scores or figures; if "
        "something depends on a library version, say so. AI changes fast: say when a fact may be out of date. For "
        "laws and policies on data and AI in Cambodia, describe them as you know them, say roughly when they applied "
        "and tell the learner to check the official source.",
        after_last="how to keep growing: build projects with real data, read papers and share your work",
    ),
    "cybersecurity": SubjectStyle(
        examples="Teach every attack so the learner can recognise and stop it: how it works, how to detect it and how "
        "to defend against it. Hands-on steps are for a practice lab only (e.g. virtual machines, TryHackMe, Hack The "
        "Box or a deliberately vulnerable app such as DVWA), aimed at lab machines and placeholder addresses (e.g. "
        "10.10.10.5 or example.com). Include short, correct commands or code with comments (Bash or Python unless the "
        "topic is about another tool). Use Cambodian situations where they fit, e.g. a Telegram scam, a fake banking "
        "app or securing a small business in Phnom Penh. Use a table when comparing tools, attacks or defences.",
        terms="standard security terms, tool names, commands and code",
        accuracy="never invent commands, tool options, CVE numbers, breach details or figures; if something depends "
        "on a version, say so. Remind the learner that testing a system without the owner's written permission is "
        "illegal. Cambodian rules on cybercrime, data protection and bank security are changing: describe them as you "
        "know them, say roughly when they applied, and tell the learner to check the official source (e.g. the "
        "Ministry of Post and Telecommunications or the National Bank of Cambodia).",
        after_last="how to keep growing: practise in labs, earn a certification and join the security community",
    ),
    "khmer-literature": SubjectStyle(
        examples="Ground each idea in Khmer texts: a short passage, verse or proverb you are sure of, then explain its "
        "words, form and meaning line by line. For verse forms, show the syllables per line and which syllables rhyme "
        "in a small table. For grammar and spelling, give wrong and right examples (❌ / ✅). Quote Khmer in Khmer "
        "script; in a lesson not written in Khmer, add a romanisation and an English translation after each quote. "
        "Use a table when comparing works, periods or forms.",
        terms="only the international terms that have no common Khmer word (e.g. literary theory terms)",
        accuracy="never invent verses, quotations, proverbs, titles, authors, dates or events. Quote a verse or "
        "proverb only if you are sure of its exact words; otherwise retell it in your own words and say so. Many "
        "classical works exist in several versions and have uncertain authors or dates: say so rather than pick one. "
        "Quote only a few lines of a modern work. Follow the spelling of the Chuon Nath dictionary.",
        after_last="how to keep going: read widely in Khmer, write every day and share your work",
    ),
    "blockchain": SubjectStyle(
        examples="Include short, correct, runnable code with comments: Python for blockchain basics and cryptography, "
        "Solidity for smart contracts and JavaScript or TypeScript for dApps. Every hands-on step uses a local chain "
        "or a public testnet with free test coins, never real money. Use Cambodian situations where they fit, e.g. "
        "Bakong, money sent home by Cambodians working abroad or tracing rice exports. Use a table when comparing "
        "chains, consensus methods or tools.",
        terms="standard technical terms, protocol and token names, and code",
        accuracy="never invent functions, protocol details, addresses, prices, statistics or details of hacks; if "
        "something depends on a version or network upgrade, say so. Never give investment advice or tell the learner "
        "to buy, sell or hold any coin or token; point out the risks and common scams instead. Rules on crypto in "
        "Cambodia are changing: describe them as you know them, say roughly when they applied and tell the learner "
        "to check the National Bank of Cambodia and the securities regulator.",
        after_last="how to keep growing: build on testnets, read audit reports and contribute to open-source projects",
    ),
    "mobile-development": SubjectStyle(
        examples="Include short, correct, runnable code with comments in the language of the topic: Dart for Flutter, "
        "TypeScript for React Native, Kotlin with Jetpack Compose for Android and Swift with SwiftUI for iOS. For "
        "topics that apply to every platform, show the idea in Flutter and React Native, or Kotlin and Swift, side by "
        "side. Say which file the code goes in and how to run it on an emulator, a simulator or a real phone. Build "
        "apps people in Cambodia use, e.g. a made-up food delivery, school or Khmer dictionary app (say it is made "
        "up), and remember many learners have Android phones, cheap phones and slow mobile data. iOS work needs a Mac "
        "with Xcode: say so, and show a way to follow along without one where there is one. Use a table when "
        "comparing frameworks, libraries or platforms.",
        terms="standard technical terms, widget, component and API names, tool names and code",
        accuracy="never invent APIs, widgets, packages, library functions, command options or app store rules. "
        "Frameworks, SDKs and store requirements change often: say when something depends on a version and tell the "
        "learner to check the official docs (Flutter, React Native, Expo, Android Developers or Apple Developer). For "
        "store fees, review rules and payments such as KHQR and Bakong, describe them as you know them, say roughly "
        "when they applied and tell the learner to check the official source (Google Play, Apple or the National Bank "
        "of Cambodia).",
        after_last="how to keep growing: publish your own apps, read the official docs and samples, and contribute "
        "to open-source projects",
    ),
    "telemetry": SubjectStyle(
        examples="Include short, correct, runnable code and config with comments: Python or JavaScript/TypeScript to "
        "instrument apps, YAML for the OpenTelemetry Collector, Prometheus and Docker Compose, and PromQL, LogQL or "
        "TraceQL for queries. Every hands-on step runs on the learner's own computer with Docker Compose or on a free "
        "plan, against a small demo app they own, e.g. a made-up food delivery API in Phnom Penh or an online shop "
        "that takes KHQR payments (say it is made up). When a lesson builds a dashboard, describe each panel: its "
        "query, chart type and what to look for. Use a table when comparing tools, signals or approaches.",
        terms="standard technical terms, tool names, metric and attribute names, query languages and code",
        accuracy="never invent tool options, config keys, API functions, metric or attribute names, query syntax, "
        "prices or free-plan limits; these tools change quickly, so say when something depends on a version or may be "
        "out of date and tell the learner to check the official docs. Treat users' data with care: collect only what "
        "is needed, never log passwords, tokens or card numbers, mask personal data in session replays and ask for "
        "consent where the law requires it. Data protection rules differ by country and Cambodia's are changing: "
        "describe them as you know them, say roughly when they applied and tell the learner to check the official "
        "source.",
        after_last="how to keep growing: instrument your own projects, practise reading dashboards and handling "
        "incidents, and contribute to open-source projects such as OpenTelemetry",
    ),
    "business": SubjectStyle(
        examples="Ground it in Cambodia with a short case about a made-up local business (say it is made up), e.g. a "
        "coffee shop in Phnom Penh or a rice exporter in Battambang. For anything with numbers, show a worked "
        "calculation step by step (in US dollars or riel). Give a simple framework, checklist or template the learner "
        "can reuse. Use a table when comparing things.",
        terms="standard business terms and abbreviations",
        accuracy="never invent laws, tax rates, statistics, company facts or figures. Cambodian laws, tax rates and "
        "rules change: give them as you know them, say roughly when they applied, and tell the learner to check the "
        "official source (e.g. the General Department of Taxation, the Ministry of Commerce or the National Bank of "
        "Cambodia).",
        after_last="how to apply this in a real business",
    ),
}


def _subject_lesson(major_id: str, major: Dict[str, Any], topic: Topic, language: str) -> List[str]:
    """A subject (e.g. Computer Science, Business) taught in the learner's language."""
    style = STYLES.get(major_id, DEFAULT_STYLE)
    lang_name = LANGUAGES.get(language, "English")
    title_en = topic.node["en"]
    where = " › ".join(n["en"] for n in topic.path)
    lines = [
        f"Write a self-study lesson on «{title_en}» for the {major['en']} roadmap.",
        f"Where it sits in the roadmap: {where}.",
        "The learner is a beginner-to-intermediate student in Cambodia studying on their own.",
    ]
    if topic.is_lesson:
        upcoming = _upcoming(major_id, topic, language)
        lines += [
            "",
            "Use this structure (Markdown):",
            f"# {title_en}",
            "- One short paragraph: what this is and why it matters.",
            "- ## What you'll learn: 3 to 5 bullet points.",
            f"- Then sections (##) that explain the ideas step by step, each with a concrete example. {style.examples}",
            "- ## Common mistakes",
            "- ## Key takeaways: bullet points.",
            "- ## Practice: two or three exercises, from easy to harder.",
            "- ## Check your understanding: three questions, then under ### Answers the answers to these and to the "
            "Practice exercises (with the working for calculations).",
            f"- ## What to learn next: {', '.join(upcoming) if upcoming else style.after_last}.",
            "Length: about 900 to 1,400 words.",
        ]
    else:
        children = [c["en"] for c in topic.node.get("children", [])]
        lines += [
            "",
            "This topic is a whole area of the roadmap. Write an overview lesson (Markdown):",
            f"# {title_en}",
            "- What the area covers and why it matters, with a real-world example.",
            f"- ## The parts: one short paragraph each on: {', '.join(children)}.",
            "- ## How they fit together, and a suggested order to study them.",
            "- ## Key takeaways: bullet points.",
            "Length: about 500 to 800 words.",
        ]
    lines += [
        "",
        f"Write the whole lesson in {lang_name}. Keep {style.terms} in English"
        + (" (put the English term in parentheses after the Khmer one the first time)" if language == "km" else "")
        + f". Be accurate: {style.accuracy}",
    ]
    return lines


def _english_lesson(major_id: str, topic: Topic, language: str) -> List[str]:
    """English, taught to Khmer speakers: rules shown in English examples, explained in the learner's language."""
    lang_name = LANGUAGES.get(language, "English")
    title_en = topic.node["en"]
    where = " › ".join(n["en"] for n in topic.path)
    lines = [
        f"Write a self-study lesson on «{title_en}» for the English Language roadmap.",
        f"Where it sits in the roadmap: {where}.",
        "The learner's first language is Khmer: a student or worker in Cambodia learning English on their own. "
        "Teach at the level this topic is usually taught.",
    ]
    if topic.is_lesson:
        upcoming = _upcoming(major_id, topic, language)
        lines += [
            "",
            "Use this structure (Markdown):",
            f"# {title_en}",
            "- One short paragraph: what this is, when it's used, why it matters, and its CEFR level (A1 to C2).",
            "- ## What you'll learn: 3 to 5 bullet points.",
            "- Then sections (##) that teach it step by step. Show every rule or pattern with several natural English "
            "example sentences, with the part being taught in **bold**. Use tables for forms and patterns (e.g. "
            "positive, negative and question forms, or verb forms). For sounds, give IPA and example words, and say "
            "when British and American English differ. For speaking and writing topics, give a short model dialogue "
            "or text and a table of useful phrases.",
            "- ## Common mistakes: the mistakes Khmer speakers often make with this and why (e.g. Khmer verbs don't "
            "change for tense, Khmer has no articles or plural endings, and some English sounds and final consonants "
            "don't exist in Khmer), as ❌ wrong / ✅ right pairs.",
            "- ## Key takeaways: bullet points.",
            "- ## Practice: three exercises, from easy to harder (e.g. fill in the gaps, correct the mistakes, then "
            "write or say something about your own life).",
            "- ## Check your understanding: three questions, then under ### Answers the answers to these and to the "
            "Practice exercises.",
            f"- ## What to learn next: {', '.join(upcoming) if upcoming else 'how to keep using English every day'}.",
            "Length: about 900 to 1,400 words, plus the examples.",
        ]
    else:
        children = [c["en"] for c in topic.node.get("children", [])]
        lines += [
            "",
            "This topic is a whole area of the roadmap. Write an overview lesson (Markdown):",
            f"# {title_en}",
            "- What the area covers and why it matters for a Khmer speaker learning English, with a few real example "
            "sentences or situations.",
            f"- ## The parts: one short paragraph each on: {', '.join(children)}, with its usual CEFR level.",
            "- ## How they fit together, and a suggested order to study them.",
            "- ## Key takeaways: bullet points.",
            "Length: about 500 to 800 words.",
        ]
    lines.append("")
    if language == "en":
        lines.append(
            "Write the whole lesson in clear, simple English suited to the topic's level: short sentences and common "
            "words, and explain any harder word the first time."
        )
    else:
        lines.append(
            f"Explain in {lang_name}. Keep every English example, model text, dialogue and exercise in English, and "
            f"give the {lang_name} meaning of each example sentence and new word (in brackets or a table column)."
            + (
                " Put the English grammar term in parentheses after the Khmer one the first time, e.g. "
                "«កាលបច្ចុប្បន្នធម្មតា (present simple)». Show pronunciation in IPA; at A1 and A2 you may add a hint "
                "in Khmer letters, marked as approximate."
                if language == "km" else ""
            )
        )
    lines.append(
        "Be accurate: use correct, natural, current English and say when British and American English differ. Never "
        "invent rules, words, facts or figures. Exam formats, scores and fees change: give the format as you know it "
        "and tell the learner to check the official website for the latest details."
    )
    return lines


def ask_context(major_id: str, topic: Topic, lesson: str) -> str:
    """What a follow-up question is answered from: where the topic sits, and the lesson."""
    where = " › ".join(n["en"] for n in topic.path)
    return f"ROADMAP TOPIC: {where}\n\nTHE LESSON THE LEARNER IS READING:\n{lesson[:MAX_LESSON_CONTEXT]}"


def _key(major_id: str, topic_id: str, language: str) -> str:
    return hashlib.sha256(f"{major_id}|{topic_id}|{language}|{LESSON_VERSION}".encode("utf-8")).hexdigest()[:64]


class LessonStore:
    def __init__(self, session_maker=None):
        self._session_maker = session_maker

    @property
    def session_maker(self):
        if self._session_maker is None:
            from database.session import async_session_maker

            self._session_maker = async_session_maker
        return self._session_maker

    async def get(self, major_id: str, topic_id: str, language: str) -> Optional[str]:
        async with self.session_maker() as s:
            row = await s.get(LearningLessonDB, _key(major_id, topic_id, language))
            return row.content if row else None

    async def save(self, major_id: str, topic_id: str, language: str, content: str, model: str = "") -> None:
        key = _key(major_id, topic_id, language)
        async with self.session_maker() as s:
            row = await s.get(LearningLessonDB, key)
            if row is None:
                s.add(LearningLessonDB(id=key, major=major_id, topic=topic_id, language=language, content=content,
                                       model=model[:128], created_at=time.time()))
            else:
                row.content, row.model, row.created_at = content, model[:128], time.time()
            await s.commit()

    async def topics_with_lessons(self, major_id: str, language: str) -> List[str]:
        async with self.session_maker() as s:
            rows = await s.execute(
                select(LearningLessonDB.id, LearningLessonDB.topic).where(
                    LearningLessonDB.major == major_id, LearningLessonDB.language == language
                )
            )
            # Lessons written for an older prompt version don't count: they will be written again.
            return [topic for key, topic in rows if key == _key(major_id, topic, language)]


lesson_store = LessonStore()
