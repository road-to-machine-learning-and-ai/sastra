"""SQLAlchemy Database Models for Sastra AI (PostgreSQL)."""
import time
from sqlalchemy import Column, String, Float, Integer, Text, Boolean, ForeignKey, Index, JSON
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class UserDB(Base):
    """User account model stored in PostgreSQL."""
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, index=True)
    email = Column(String(128), unique=True, index=True, nullable=False)
    name = Column(String(128), nullable=False)
    password_hash = Column(String(256), nullable=False)
    role = Column(String(32), default="member", nullable=False)  # admin, member, guest
    status = Column(String(32), default="active", server_default="active", nullable=False)  # active, locked
    avatar = Column(Text, nullable=True)
    created_at = Column(Float, default=time.time, nullable=False)
    updated_at = Column(Float, default=time.time, onupdate=time.time, nullable=False)

    # Relationships
    sessions = relationship("ChatSessionDB", back_populates="user", cascade="all, delete-orphan")


class CustomProviderDB(Base):
    """Custom and system AI model endpoints configuration."""
    __tablename__ = "custom_providers"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    type = Column(String(32), default="custom", nullable=False)  # builtin, custom
    status = Column(String(32), default="active", nullable=False)  # active, inactive
    base_url = Column(String(512), nullable=False)
    model = Column(String(128), nullable=False)
    api_key = Column(String(512), nullable=True)
    latency_ms = Column(Float, default=0.0, nullable=False)
    description = Column(Text, nullable=True)
    created_at = Column(Float, default=time.time, nullable=False)


class ActivityLogDB(Base):
    """Telemetry and activity audit logs."""
    __tablename__ = "activity_logs"

    id = Column(String(64), primary_key=True, index=True)
    timestamp = Column(Float, default=time.time, index=True, nullable=False)
    action = Column(String(128), index=True, nullable=False)
    user_email = Column(String(128), index=True, nullable=False)
    provider = Column(String(64), default="gemini", nullable=False)
    status_code = Column(Integer, default=200, nullable=False)
    latency_ms = Column(Float, default=0.0, nullable=False)
    tokens_est = Column(Integer, default=0, nullable=False)
    details = Column(Text, nullable=True)


class ChatSessionDB(Base):
    """User chat session thread."""
    __tablename__ = "chat_sessions"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    title = Column(String(256), nullable=False, default="New Conversation")
    created_at = Column(Float, default=time.time, nullable=False)
    updated_at = Column(Float, default=time.time, onupdate=time.time, nullable=False)

    user = relationship("UserDB", back_populates="sessions")
    messages = relationship("ChatMessageDB", back_populates="session", cascade="all, delete-orphan")


class ChatMessageDB(Base):
    """Individual message stored in PostgreSQL."""
    __tablename__ = "chat_messages"

    id = Column(String(64), primary_key=True, index=True)
    session_id = Column(String(64), ForeignKey("chat_sessions.id", ondelete="CASCADE"), index=True, nullable=False)
    role = Column(String(32), nullable=False)  # user, assistant, system
    content = Column(Text, nullable=False)
    mode = Column(String(32), default="chat", nullable=False)
    provider = Column(String(64), default="gemini", nullable=False)
    created_at = Column(Float, default=time.time, nullable=False)

    session = relationship("ChatSessionDB", back_populates="messages")


class ChatTurnDB(Base):
    """One user message and the AI's reply.

    Serves two purposes: the conversation context sent back to the model for a
    session, and the per-user transcript shown in the admin portal. Keyed by
    email rather than a users.id foreign key because guests have no account row.
    """
    __tablename__ = "chat_turns"

    id = Column(String(64), primary_key=True)
    timestamp = Column(Float, default=time.time, nullable=False)
    user_email = Column(String(128), nullable=False)
    session_id = Column(String(64), nullable=False, default="")
    user_message = Column(Text, nullable=False, default="")
    ai_response = Column(Text, nullable=False, default="")
    # Base64 data URLs the user attached to this turn (data:image/...;base64,...),
    # so the transcript can re-render previews after a logout/login or on another
    # device. Empty list for text-only turns.
    images = Column(JSON, nullable=False, default=list)
    provider = Column(String(64), nullable=False, default="gemini")
    model = Column(String(128), nullable=False, default="")
    tokens_used = Column(Integer, nullable=False, default=0)
    tool_calls = Column(JSON, nullable=False, default=list)
    has_document = Column(Boolean, nullable=False, default=False)
    # Set when the user clears a conversation: the turn stays in the admin
    # transcript but is no longer sent to the model as context.
    context_cleared = Column(Boolean, nullable=False, default=False)

    __table_args__ = (
        Index("ix_chat_turns_user_time", "user_email", "timestamp"),
        Index("ix_chat_turns_session_user", "session_id", "user_email"),
    )


class DemoRequestDB(Base):
    """A "Book Demo" contact request submitted from the public site."""
    __tablename__ = "demo_requests"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    email = Column(String(128), index=True, nullable=False)
    message = Column(Text, nullable=True)
    status = Column(String(32), default="new", nullable=False)  # new, contacted, closed
    created_at = Column(Float, default=time.time, index=True, nullable=False)


class AppMetaDB(Base):
    """Small key/value table for one-off markers such as completed data imports."""
    __tablename__ = "app_meta"

    key = Column(String(64), primary_key=True)
    value = Column(Text, nullable=False, default="")


class NewsStoryDB(Base):
    """Deduplicated public headline metadata collected by the hourly worker."""
    __tablename__ = "news_stories"

    id = Column(String(64), primary_key=True)
    title = Column(Text, nullable=False)
    url = Column(Text, nullable=False)
    source = Column(String(256), nullable=False)
    region = Column(String(32), nullable=False, index=True)
    sector = Column(String(64), nullable=False, index=True)
    published_at = Column(Float, nullable=False, index=True)
    first_seen_at = Column(Float, nullable=False)
    last_seen_at = Column(Float, nullable=False, index=True)


class WorkspaceFolderDB(Base):
    """A folder in the Files workspace.

    owner_id is a plain string (not a users.id foreign key) because guests use
    the workspace too and have no users row.
    """
    __tablename__ = "workspace_folders"

    id = Column(String(32), primary_key=True)
    owner_id = Column(String(64), index=True, nullable=False)
    name = Column(String(200), nullable=False)
    created_at = Column(Float, default=time.time, nullable=False)
    updated_at = Column(Float, default=time.time, onupdate=time.time, nullable=False)


class WorkspaceFileDB(Base):
    """An uploaded PDF/image and its transcription (content: WorkspaceContent JSON)."""
    __tablename__ = "workspace_files"

    id = Column(String(32), primary_key=True)
    owner_id = Column(String(64), index=True, nullable=False)
    folder_id = Column(String(32), ForeignKey("workspace_folders.id", ondelete="CASCADE"), index=True, nullable=False)
    name = Column(String(255), nullable=False)
    mime_type = Column(String(64), nullable=False)
    size_bytes = Column(Integer, nullable=False, default=0)
    # Relative to the workspace directory: <owner>/<file id>/original.<ext>
    storage_path = Column(String(512), nullable=False)
    page_count = Column(Integer, nullable=True)
    status = Column(String(16), nullable=False, default="processing")  # processing, ready, failed
    error = Column(Text, nullable=True)
    progress_done = Column(Integer, nullable=False, default=0)
    progress_total = Column(Integer, nullable=False, default=0)
    version = Column(Integer, nullable=False, default=0)
    word_count = Column(Integer, nullable=False, default=0)
    content = Column(JSON, nullable=True)
    created_at = Column(Float, default=time.time, nullable=False)
    updated_at = Column(Float, default=time.time, onupdate=time.time, nullable=False)
