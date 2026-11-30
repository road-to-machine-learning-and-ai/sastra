"""Pydantic schemas for request/response validation."""
from pydantic import BaseModel, Field, HttpUrl, StringConstraints
from typing import Annotated, List, Optional, Literal, Dict, Any


# ---------- Chat ----------

class Question(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000, description="The user's question")


class Answer(BaseModel):
    answer: str
    model: str
    tokens_used: Optional[int] = None
    session_id: Optional[str] = None


class Message(BaseModel):
    role: str = Field(..., pattern="^(user|assistant|system)$")
    content: str


class ContextRef(BaseModel):
    """A news story or lesson the user mentioned with "@" in the chat box."""

    kind: Literal["news", "lesson"]
    # A news story's id, or a lesson's "<major>/<topic>".
    id: Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,64}(/[a-z0-9-]{1,64})?$")]
    attached: bool = Field(default=False, description="Came with this very message (the others were mentioned earlier in the conversation).")


class ChatRequest(BaseModel):
    message: str = Field(default="", max_length=16000)
    session_id: Optional[str] = None
    user_email: Optional[str] = None
    user_id: Optional[str] = None
    mode: str = Field(default="chat")
    provider: str = Field(default="gemini")
    model: Optional[str] = Field(default=None, description="Specific model identifier to execute (e.g. gemma4:latest, gemma3:4b, deepseek-coder:6.7b).")
    response_language: Optional[str] = Field(default="km", description="Reply language: auto (match the user's message), km (Khmer), en (English), fr (French), zh (Chinese).")
    # Attachments
    image_urls: List[str] = Field(
        default_factory=list,
        description="Publicly reachable image URLs the model should see (multimodal).",
    )
    image_data: List[str] = Field(
        default_factory=list,
        description=(
            "Inline base64-encoded image data URLs (data:image/png;base64,...). "
            "Useful for paste/drop in the chat UI."
        ),
    )
    images: Optional[List[str]] = Field(
        default=None,
        description="Alias for image_data from frontend payloads.",
    )
    document_ids: List[str] = Field(
        default_factory=list,
        description="RAG document IDs to ground the answer in.",
    )
    selected_document_ids: Optional[List[str]] = Field(
        default=None,
        description="Alias for document_ids from frontend payloads.",
    )
    workspace_file_ids: List[Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,64}$")]] = Field(
        default_factory=list,
        max_length=5,
        description="Files-workspace documents of this user whose full transcribed text the model reads (e.g. to summarise them).",
    )
    attached_file_ids: List[Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,64}$")]] = Field(
        default_factory=list,
        max_length=5,
        description="The workspace_file_ids attached to this very message (the others were attached earlier in the conversation). A short request like 'summarise' refers to these.",
    )
    context_refs: List[ContextRef] = Field(
        default_factory=list,
        max_length=10,
        description="News stories and lessons the user mentioned with \"@\"; the model reads them.",
    )
    use_tools: bool = Field(default=False, description="Enable tool calling for this turn.")
    regenerate: bool = Field(
        default=False,
        description="Write a new answer to the session's latest message: the previous answer is replaced, not kept as context.",
    )
    history: Optional[List[Message]] = Field(default=None, deprecated=True)

    class Config:
        extra = "ignore"

    def get_image_data(self) -> List[str]:
        return self.images if self.images is not None else self.image_data

    def get_document_ids(self) -> List[str]:
        return self.selected_document_ids if self.selected_document_ids is not None else self.document_ids


ReplyLanguage = Literal["auto", "km", "en", "fr", "zh"]


class SuggestionsRequest(BaseModel):
    """Suggestions for the latest turn of one of the user's conversations."""
    session_id: str = Field(..., min_length=1, max_length=64)
    # The start of the latest user message on the user's screen: suggestions are only made when
    # the server's latest turn is that one (never for an older or another conversation's turn).
    user_message_start: str = Field(default="", max_length=1000)
    reply_language: ReplyLanguage = "auto"
    refresh: bool = False
    # Questions already shown for this turn, so a refresh offers new ones.
    exclude: List[Annotated[str, StringConstraints(max_length=300)]] = Field(default_factory=list, max_length=15)
    # What the conversation involves, so only actions that make sense are offered.
    context: List[Literal["documents", "images"]] = Field(default_factory=list, max_length=2)


class ToolCallRecord(BaseModel):
    name: str
    args: Dict[str, Any] = Field(default_factory=dict)
    result_preview: str = Field(default="", description="Truncated tool result for the client.")


class ChatResponse(BaseModel):
    reply: str
    model: str
    session_id: str
    tokens_used: Optional[int] = None
    tool_calls: List[ToolCallRecord] = Field(default_factory=list)
    citations: List[Dict[str, Any]] = Field(
        default_factory=list,
        description="RAG citations: [{document_id, chunk_id, source, snippet}, ...]",
    )


# ---------- Documents (RAG) ----------

class DocumentMetadata(BaseModel):
    id: str
    name: str
    source_type: Literal["pdf", "text", "url", "markdown"]
    size_bytes: int
    chunks: int
    created_at: str
    metadata: Dict[str, Any] = Field(default_factory=dict)


class DocumentList(BaseModel):
    documents: List[DocumentMetadata]


class IngestTextRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    text: str = Field(..., min_length=1, max_length=200_000)
    metadata: Dict[str, Any] = Field(default_factory=dict)


class IngestUrlRequest(BaseModel):
    url: HttpUrl
    name: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


# ---------- Tools ----------

class ToolDescriptor(BaseModel):
    name: str
    description: str
    parameters: Dict[str, Any]  # JSON schema


class ToolList(BaseModel):
    tools: List[ToolDescriptor]


# ----------------------------------------------------------------- Agent mode

class AgentWorkspaceRequest(BaseModel):
    path: str = Field(
        ...,
        min_length=1,
        description="Absolute path to a project directory on the machine running the backend.",
    )


class AgentRunRequest(BaseModel):
    goal: str = Field(
        ...,
        min_length=3,
        max_length=8000,
        description="What the agent should accomplish, in natural language.",
    )
    workspace_path: Optional[str] = Field(
        default=None,
        description="Open this project before running. Defaults to the already-open workspace.",
    )
    model: Optional[str] = Field(default=None, description="Override the agent model.")
    max_rounds: Optional[int] = Field(
        default=None, ge=1, le=60,
        description="Cap on model/tool rounds for this run.",
    )


class AgentPatch(BaseModel):
    id: str
    kind: str
    path: str
    rationale: str
    diff: str
    status: str
    added: int = 0
    removed: int = 0
    error: Optional[str] = None


class PatchActionResponse(BaseModel):
    patch: Dict[str, Any]
    summary: Dict[str, Any]
