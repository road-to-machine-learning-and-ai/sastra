"""Authentication: password hashing, JWT tokens, and the user repository (PostgreSQL)."""
import os
import json
import time
import hmac
import hashlib
import base64
import secrets
import logging
from pathlib import Path
from typing import Optional, Dict, Any, List

from sqlalchemy import select, func, delete as sa_delete
from sqlalchemy.exc import IntegrityError

from database.models import UserDB, ChatTurnDB

logger = logging.getLogger("cambo.auth")
from config import settings as _settings

JWT_SECRET_FILE = Path(__file__).resolve().parent.parent / "data" / ".jwt_secret"


def _load_jwt_secret() -> str:
    """JWT_SECRET from the environment, or else a random one kept in data/.jwt_secret.

    Generating one means a fresh install (e.g. `docker compose up` on a new
    machine) works without manual setup, while sessions still survive restarts.
    """
    configured = _settings.jwt_secret or os.environ.get("JWT_SECRET")
    if configured:
        return configured
    try:
        if JWT_SECRET_FILE.exists():
            return JWT_SECRET_FILE.read_text(encoding="utf-8").strip()
        secret = secrets.token_hex(32)
        JWT_SECRET_FILE.parent.mkdir(parents=True, exist_ok=True)
        JWT_SECRET_FILE.write_text(secret, encoding="utf-8")
        JWT_SECRET_FILE.chmod(0o600)
        logger.warning("JWT_SECRET is not set; generated a random one in %s", JWT_SECRET_FILE)
        return secret
    except OSError as e:
        logger.error("JWT_SECRET is not set and %s is not writable: %s", JWT_SECRET_FILE, e)
        return ""


JWT_SECRET = _load_jwt_secret()
TOKEN_EXPIRE_SECONDS = 7 * 24 * 3600  # 7 days


def _b64_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("utf-8")


def _b64_decode(data: str) -> bytes:
    padding = 4 - (len(data) % 4)
    if padding != 4:
        data += "=" * padding
    return base64.urlsafe_b64decode(data.encode("utf-8"))


def hash_password(password: str) -> str:
    """Hash password using PBKDF2-HMAC-SHA256 with random salt."""
    salt = secrets.token_hex(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return f"{salt}${key.hex()}"


def verify_password(password: str, hashed: str) -> bool:
    """Verify password against stored salt$hash."""
    try:
        salt, key_hex = hashed.split("$", 1)
        key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
        return hmac.compare_digest(key.hex(), key_hex)
    except Exception:
        return False


def create_access_token(payload: Dict[str, Any], expires_in: int = TOKEN_EXPIRE_SECONDS) -> str:
    """Create a signed HMAC-SHA256 JWT token."""
    if not JWT_SECRET:
        raise RuntimeError("JWT_SECRET is not configured")
    header = {"alg": "HS256", "typ": "JWT"}
    token_payload = payload.copy()
    token_payload["exp"] = int(time.time()) + expires_in
    token_payload["iat"] = int(time.time())

    header_b64 = _b64_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64_encode(json.dumps(token_payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("utf-8")

    signature = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    sig_b64 = _b64_encode(signature)

    return f"{header_b64}.{payload_b64}.{sig_b64}"


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    """Verify and decode a signed JWT token."""
    try:
        parts = token.strip().split(".")
        if len(parts) != 3:
            return None
        header_b64, payload_b64, sig_b64 = parts
        signing_input = f"{header_b64}.{payload_b64}".encode("utf-8")

        if not JWT_SECRET:
            return None
        expected_sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64_decode(sig_b64)

        if not hmac.compare_digest(expected_sig, actual_sig):
            return None

        payload = json.loads(_b64_decode(payload_b64).decode("utf-8"))
        if payload.get("exp", 0) < time.time():
            return None  # Expired

        return payload
    except Exception as e:
        logger.debug("Token decode error: %s", e)
        return None


USER_FIELDS = ("id", "email", "name", "password_hash", "role", "status", "avatar", "created_at")
UPDATABLE_FIELDS = ("name", "avatar", "role", "password_hash", "status")


def _user_dict(u: UserDB) -> dict:
    return {f: getattr(u, f) for f in USER_FIELDS}


class UserRepository:
    """User accounts, stored in the `users` table (PostgreSQL)."""

    def __init__(self, session_maker=None):
        self._session_maker = session_maker

    @property
    def session_maker(self):
        if self._session_maker is None:
            from database.session import async_session_maker
            self._session_maker = async_session_maker
        return self._session_maker

    async def list_all(self) -> List[dict]:
        async with self.session_maker() as s:
            rows = (await s.execute(select(UserDB).order_by(UserDB.created_at))).scalars().all()
            return [_user_dict(u) for u in rows]

    async def count(self) -> int:
        async with self.session_maker() as s:
            return (await s.execute(select(func.count()).select_from(UserDB))).scalar_one()

    async def find_by_email(self, email: str) -> Optional[dict]:
        target = email.strip().lower()
        async with self.session_maker() as s:
            user = (await s.execute(select(UserDB).where(UserDB.email == target))).scalar_one_or_none()
            if user is not None:
                return _user_dict(user)
            # Allow signing in by display name only when exactly one account has it;
            # names aren't unique, so an ambiguous name must not pick an account.
            by_name = (await s.execute(
                select(UserDB).where(func.lower(UserDB.name) == target).limit(2)
            )).scalars().all()
            return _user_dict(by_name[0]) if len(by_name) == 1 else None

    async def find_by_id(self, user_id: str) -> Optional[dict]:
        async with self.session_maker() as s:
            user = await s.get(UserDB, user_id)
            return _user_dict(user) if user is not None else None

    async def create_user(self, email: str, name: str, password: str, role: str = "member", status: str = "active") -> dict:
        email_clean = email.strip().lower()
        user = UserDB(
            id=f"usr-{secrets.token_hex(6)}",
            email=email_clean,
            name=name.strip(),
            password_hash=hash_password(password),
            created_at=time.time(),
            role=role,
            status=status,
            avatar=f"https://api.dicebear.com/7.x/bottts/svg?seed={name.strip().replace(' ', '')}",
        )
        async with self.session_maker() as s:
            s.add(user)
            try:
                await s.commit()
            except IntegrityError as e:
                await s.rollback()
                raise ValueError("Email already registered") from e
            return _user_dict(user)

    async def update_user(self, user_id: str, updates: dict) -> Optional[dict]:
        async with self.session_maker() as s:
            user = await s.get(UserDB, user_id)
            if user is None:
                return None
            for k, v in updates.items():
                if v is not None and k in UPDATABLE_FIELDS:
                    setattr(user, k, v)
            await s.commit()
            return _user_dict(user)

    async def delete_user(self, user_id: str) -> Optional[dict]:
        """Delete an account and its chat transcripts. Returns the deleted user, or None."""
        async with self.session_maker() as s:
            user = await s.get(UserDB, user_id)
            if user is None:
                return None
            deleted = _user_dict(user)
            await s.execute(sa_delete(ChatTurnDB).where(ChatTurnDB.user_email == user.email))
            await s.delete(user)
            await s.commit()
            return deleted


user_repo = UserRepository()
