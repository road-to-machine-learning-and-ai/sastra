"""Per-request context shared with code that has no access to the request.

Chat routes set the authenticated user here so model-invoked tools (e.g.
rag_query) can scope what they read to that user.
"""
from __future__ import annotations

import contextvars
from typing import Optional

current_user: contextvars.ContextVar[Optional[dict]] = contextvars.ContextVar(
    "current_user", default=None
)


def is_admin(user: Optional[dict]) -> bool:
    return bool(user) and user.get("role") == "admin"


def can_access_document(user: Optional[dict], meta_metadata: Optional[dict]) -> bool:
    """A RAG document is visible to its owner and to admins.

    Documents without an owner (ingested before ownership was recorded) are
    admin-only, so they can't leak to arbitrary users.
    """
    if not user:
        return False
    if is_admin(user):
        return True
    owner = (meta_metadata or {}).get("owner_id")
    return owner is not None and owner == user.get("id")
