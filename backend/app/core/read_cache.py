"""Lightweight read cache for slow remote Postgres reads with commit invalidation."""
from __future__ import annotations

import threading
import time
from typing import Iterable

from sqlalchemy import event
from sqlalchemy.orm import Session
from starlette.types import ASGIApp, Message, Receive, Scope, Send

_CACHE_LOCK = threading.RLock()
_CACHE: dict[str, tuple[float, int, list[tuple[bytes, bytes]], bytes]] = {}
_CACHE_TTL_SECONDS = 300.0
_MAX_CACHE_ENTRIES = 128

_CACHEABLE_PREFIXES = (
    "/teachers",
    "/rooms",
    "/classes",
    "/subjects",
    "/timeslots",
    "/teacher-availabilities",
    "/teacher-subjects",
    "/academic-structure",
    "/academic-subjects",
    "/teaching-assignments",
    "/validate",
    "/constraints",
    "/timetable",
    "/calendar/",
    "/semester/",
)

_SKIP_PREFIXES = (
    "/generate",
    "/teachers/import",
    "/classes/import",
    "/database/",
)


def clear_read_cache() -> None:
    """Clear all cached GET responses."""
    with _CACHE_LOCK:
        _CACHE.clear()


def register_commit_invalidation() -> None:
    """Invalidate cached responses whenever any SQLAlchemy Session commits."""
    @event.listens_for(Session, "after_commit")
    def _on_after_commit(session):
        clear_read_cache()


def _is_cacheable(method: str, path: str, headers: Iterable[tuple[bytes, bytes]]) -> bool:
    if method != "GET":
        return False
    if any(path.startswith(prefix) for prefix in _SKIP_PREFIXES):
        return False
    if not any(path.startswith(prefix) for prefix in _CACHEABLE_PREFIXES):
        return False
    for k, v in headers:
        if k.lower() == b"cache-control" and b"no-cache" in v.lower():
            return False
    return True


class ReadCacheMiddleware:
    """Pure ASGI cache middleware for idempotent GET endpoints on remote databases."""

    def __init__(self, app: ASGIApp, enabled: bool = True, ttl_seconds: float = _CACHE_TTL_SECONDS):
        self.app = app
        self.enabled = enabled
        self.ttl_seconds = ttl_seconds

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if not self.enabled or scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        method = scope.get("method", "GET").upper()
        path = scope.get("path", "")

        # Mutations immediately invalidate cache (except read-only preview endpoints)
        if method in {"POST", "PUT", "PATCH", "DELETE"}:
            if not path.endswith("/preview") and not path.endswith("/suggestions"):
                clear_read_cache()
            await self.app(scope, receive, send)
            return

        if not _is_cacheable(method, path, scope.get("headers", ())):
            await self.app(scope, receive, send)
            return

        query_bytes = scope.get("query_string", b"")
        cache_key = f"{path}?{query_bytes.decode('latin-1')}" if query_bytes else path
        now = time.monotonic()

        with _CACHE_LOCK:
            hit = _CACHE.get(cache_key)
            if hit is not None and (now - hit[0]) < self.ttl_seconds:
                _, status_code, headers, body = hit
                await send({
                    "type": "http.response.start",
                    "status": status_code,
                    "headers": list(headers),
                })
                await send({
                    "type": "http.response.body",
                    "body": body,
                    "more_body": False,
                })
                return

        response_status = 200
        response_headers: list[tuple[bytes, bytes]] = []
        chunks: list[bytes] = []

        async def _capture_send(message: Message) -> None:
            nonlocal response_status, response_headers
            if message["type"] == "http.response.start":
                response_status = message["status"]
                response_headers = [
                    (k, v)
                    for k, v in message.get("headers", [])
                    if k.lower() not in {b"content-length", b"content-encoding"}
                ]
            elif message["type"] == "http.response.body":
                body_part = message.get("body", b"")
                if body_part:
                    chunks.append(body_part)
                if not message.get("more_body", False) and response_status == 200:
                    full_body = b"".join(chunks)
                    content_type = dict((k.lower(), v.lower()) for k, v in response_headers).get(b"content-type", b"")
                    if b"application/json" in content_type and len(full_body) <= 2_500_000:
                        final_headers = response_headers + [(b"content-length", str(len(full_body)).encode("ascii"))]
                        with _CACHE_LOCK:
                            if len(_CACHE) >= _MAX_CACHE_ENTRIES:
                                _CACHE.clear()
                            _CACHE[cache_key] = (time.monotonic(), response_status, final_headers, full_body)
            await send(message)

        await self.app(scope, receive, _capture_send)
