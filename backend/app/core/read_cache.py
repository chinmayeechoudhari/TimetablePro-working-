"""Lightweight read cache for slow remote Postgres reads with scoped invalidation & warming."""
from __future__ import annotations

import asyncio
import contextvars
import logging
import os
import threading
import time
from typing import Iterable

import httpx
from sqlalchemy import event
from sqlalchemy.orm import Session
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger("timetable.cache")

_CACHE_LOCK = threading.RLock()
_CACHE: dict[str, tuple[float, int, list[tuple[bytes, bytes]], bytes]] = {}
_CACHE_TTL_SECONDS = 1800.0
_MAX_CACHE_ENTRIES = 256
_ACTIVE_MUTATION_PATH: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "_active_mutation_path", default=None
)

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

_TABLE_INVALIDATION_PREFIXES: dict[str, tuple[str, ...]] = {
    "constraint": ("/constraints", "/validate"),
    "constraints": ("/constraints", "/validate"),
    "teacher_availability": ("/teacher-availabilities", "/validate", "/semester/"),
    "teacher_date_unavailability": ("/teacher-availabilities", "/validate", "/semester/"),
    "calendar_event": ("/calendar/", "/semester/", "/validate"),
    "academic_term": ("/calendar/", "/semester/", "/validate"),
    "timetable": ("/timetable", "/validate", "/semester/"),
    "scheduled_session": ("/semester/", "/timetable"),
    "timetable_version": ("/semester/", "/timetable"),
}


def clear_read_cache(prefixes: tuple[str, ...] | None = None) -> None:
    """Clear cached GET responses, optionally restricted to keys matching prefixes."""
    with _CACHE_LOCK:
        if not prefixes:
            _CACHE.clear()
            return
        stale_keys = [
            key
            for key in _CACHE
            if any(key.startswith(prefix) for prefix in prefixes)
        ]
        for key in stale_keys:
            _CACHE.pop(key, None)


def _invalidation_prefixes_for_path(path: str) -> tuple[str, ...] | None:
    """Return impacted GET prefixes for a mutation path, or None to clear everything."""
    if path.startswith("/constraints"):
        return ("/constraints", "/validate")
    if path.startswith("/teacher-availabilities"):
        return ("/teacher-availabilities", "/validate", "/semester/")
    if path.startswith("/calendar/"):
        return ("/calendar/", "/semester/", "/validate")
    if path.startswith("/semester/"):
        return ("/semester/", "/timetable", "/validate")
    if path.startswith("/generate"):
        return ("/timetable", "/validate", "/semester/")
    return None


def register_commit_invalidation() -> None:
    """Invalidate only impacted cached responses whenever a SQLAlchemy Session commits."""

    @event.listens_for(Session, "after_flush")
    def _on_after_flush(session, flush_context):
        touched = session.info.setdefault("touched_tables", set())
        for obj in session.new:
            touched.add(getattr(type(obj), "__tablename__", ""))
        for obj in session.dirty:
            touched.add(getattr(type(obj), "__tablename__", ""))
        for obj in session.deleted:
            touched.add(getattr(type(obj), "__tablename__", ""))

    @event.listens_for(Session, "after_commit")
    def _on_after_commit(session):
        touched = session.info.pop("touched_tables", None) or set()
        active_path = _ACTIVE_MUTATION_PATH.get()
        if active_path is not None:
            clear_read_cache(_invalidation_prefixes_for_path(active_path))
            return
        if not touched:
            return
        mapped_prefixes: list[str] = []
        for tbl in touched:
            mapped = _TABLE_INVALIDATION_PREFIXES.get(tbl)
            if mapped is None:
                clear_read_cache(None)
                return
            mapped_prefixes.extend(mapped)
        clear_read_cache(tuple(set(mapped_prefixes)))


async def warm_read_cache(app, paths: list[str] | None = None, bypass_hit: bool = False) -> None:
    """Background-warm common read endpoints directly via ASGI into ReadCacheMiddleware."""
    if "PYTEST_CURRENT_TEST" in os.environ:
        return
    headers = {"X-Cache-Refresh": "1"} if bypass_hit else {}
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1", timeout=30.0, headers=headers) as client:
            if paths is None:
                wave1 = [
                    "/teachers",
                    "/rooms",
                    "/classes",
                    "/subjects",
                    "/timeslots",
                    "/academic-structure",
                    "/constraints",
                    "/timetable",
                    "/calendar/terms",
                    "/validate",
                ]
                await asyncio.gather(*(client.get(p) for p in wave1), return_exceptions=True)

                terms_res = await client.get("/calendar/terms")
                terms = terms_res.json() if terms_res.status_code == 200 else []
                active = next((t for t in terms if t.get("status") == "active"), terms[0] if terms else None)
                if active and active.get("term_id"):
                    tid = active["term_id"]
                    wave2 = [
                        f"/constraints?term_id={tid}",
                        "/constraints/suggestions",
                        f"/calendar/terms/{tid}/events",
                        f"/academic-subjects?term_id={tid}",
                        f"/teaching-assignments/groups?term_id={tid}",
                        f"/teaching-assignments?term_id={tid}",
                        "/teacher-availabilities",
                        "/teacher-availabilities/dates",
                        f"/semester/terms/{tid}/versions?include_sessions=false&include_active_sessions=true&published_only=false",
                        f"/semester/terms/{tid}/versions?include_sessions=false&include_active_sessions=true&published_only=true",
                    ]
                    await asyncio.gather(*(client.get(p) for p in wave2), return_exceptions=True)
            else:
                await asyncio.gather(*(client.get(p) for p in paths), return_exceptions=True)
        logger.info("Background API read cache warmed (%d entries)", len(_CACHE))
    except Exception as exc:
        logger.debug("Background cache warm skipped: %s", exc)


_REWARM_LOCK = threading.Lock()
_REWARM_RUNNING = False


async def _rewarm_after_mutation(app, path: str) -> None:
    global _REWARM_RUNNING
    if "PYTEST_CURRENT_TEST" in os.environ or app is None:
        return
    with _REWARM_LOCK:
        if _REWARM_RUNNING:
            return
        _REWARM_RUNNING = True
    try:
        await asyncio.sleep(0.15)
        targets: list[str] = []
        if path.startswith("/constraints"):
            targets = ["/constraints", "/constraints?term_id=1", "/validate"]
        elif path.startswith("/teacher-availabilities"):
            targets = [
                "/teacher-availabilities",
                "/teacher-availabilities/dates",
                "/validate",
            ]
        elif path.startswith("/calendar/"):
            targets = ["/calendar/terms", "/calendar/terms/1/events", "/validate"]
        elif path.startswith("/semester/") or path.startswith("/generate"):
            targets = [
                "/timetable",
                "/validate",
                "/semester/terms/1/versions?include_sessions=false&include_active_sessions=true&published_only=false",
                "/semester/terms/1/versions?include_sessions=false&include_active_sessions=true&published_only=true",
            ]
        if targets:
            await warm_read_cache(app, paths=targets)
    finally:
        with _REWARM_LOCK:
            _REWARM_RUNNING = False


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

        # Mutations immediately invalidate only impacted prefixes (except read-only previews)
        if method in {"POST", "PUT", "PATCH", "DELETE"}:
            is_readonly_post = (
                path.endswith("/preview")
                or path.endswith("/suggestions")
            )
            if is_readonly_post:
                await self.app(scope, receive, send)
                return

            prefixes = _invalidation_prefixes_for_path(path)
            clear_read_cache(prefixes)
            token = _ACTIVE_MUTATION_PATH.set(path)
            try:
                await self.app(scope, receive, send)
            finally:
                _ACTIVE_MUTATION_PATH.reset(token)
                # Ensure any in-flight concurrent GET that raced during mutation is purged
                clear_read_cache(prefixes)
                app_obj = scope.get("app")
                if app_obj is not None and prefixes is not None:
                    asyncio.create_task(_rewarm_after_mutation(app_obj, path))
            return

        if not _is_cacheable(method, path, scope.get("headers", ())):
            await self.app(scope, receive, send)
            return

        query_bytes = scope.get("query_string", b"")
        cache_key = f"{path}?{query_bytes.decode('latin-1')}" if query_bytes else path
        bypass_hit = any(
            k.lower() == b"x-cache-refresh" and v == b"1"
            for k, v in scope.get("headers", ())
        )
        now = time.monotonic()

        with _CACHE_LOCK:
            hit = None if bypass_hit else _CACHE.get(cache_key)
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
                    if b"application/json" in content_type and len(full_body) <= 5_000_000:
                        final_headers = response_headers + [(b"content-length", str(len(full_body)).encode("ascii"))]
                        with _CACHE_LOCK:
                            if len(_CACHE) >= _MAX_CACHE_ENTRIES:
                                _CACHE.clear()
                            _CACHE[cache_key] = (time.monotonic(), response_status, final_headers, full_body)
            await send(message)

        await self.app(scope, receive, _capture_send)
