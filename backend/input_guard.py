"""Refuse requests Postgres, bcrypt or the JSON encoder cannot take, with a 400 instead of a 500.

QA 2026-10-24 findings 6 and 7:
  * A NUL character (U+0000) in any text value answered 500: bcrypt refuses it on the unauthenticated sign-in, and
    Postgres refuses it in a query value or a stored string. Checked in the path, the query string and every string
    (and key) of a JSON body, so no route has to remember to.
  * A JSON NaN / Infinity / -Infinity literal parsed, failed the schema's allow_inf_nan=False, and then the 422 body
    echoed `input: nan`, which the JSON encoder cannot write, so the error response itself became a 500. It is
    refused here, before validation, with the reason.

Audit BE-1 (2026-12-05): a JSON body was read whole and parsed before any sign-in check, with no size limit, and
parsing takes many times the body's size in memory (a 2 MB body peaked at 50.6 MB, measured that day), so one large
anonymous POST /auth/login could exhaust a 512 MB instance. A body over MAX_JSON_BODY_BYTES is now refused with a 413
before it is parsed: by its Content-Length when it states one, else by counting while it is read. No route takes a JSON
body near that size. File uploads are multipart and keep their own caps (avatar 2 MB, month files 100 MB), so they are
not limited here. A body with no Content-Type is read and checked like JSON, because the framework parses it as JSON.

Pure ASGI so the body can be read once and handed on unchanged. Registered first in backend/main.py, which makes it
the innermost middleware: CORS still wraps its answers. A body that is not JSON, or is not valid JSON, is passed on
untouched for the framework to answer as it does today.
"""
from __future__ import annotations

import json

from starlette.responses import JSONResponse

NUL_MESSAGE = "A text value contains a NUL character (U+0000), which isn't allowed. Remove it and try again."
NAN_MESSAGE = "The request body contains NaN or Infinity, which JSON doesn't allow. Send a finite number."
MAX_JSON_BODY_BYTES = 1024 * 1024
TOO_LARGE_MESSAGE = "The request body is too large (over 1 MB)."


class _NotFinite(ValueError):
    pass


def _refuse_constant(name: str):
    raise _NotFinite(name)


def _has_nul(value) -> bool:
    if isinstance(value, str):
        return "\x00" in value
    if isinstance(value, dict):
        return any(_has_nul(k) or _has_nul(v) for k, v in value.items())
    if isinstance(value, list):
        return any(_has_nul(v) for v in value)
    return False


def _header(scope, wanted: bytes) -> bytes | None:
    for name, value in scope["headers"]:
        if name == wanted:
            return value
    return None


def _media(scope) -> bytes:
    value = _header(scope, b"content-type")
    return value.split(b";", 1)[0].strip().lower() if value is not None else b""


def _is_json(scope) -> bool:
    media = _media(scope)
    return media == b"application/json" or media.endswith(b"+json")


def _states_too_large(scope) -> bool:
    value = _header(scope, b"content-length")
    return value is not None and value.strip().isdigit() and int(value) > MAX_JSON_BODY_BYTES


def _too_large():
    return JSONResponse({"detail": TOO_LARGE_MESSAGE}, status_code=413)


class InputGuardMiddleware:
    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        # %00 survives in the raw query string; the path arrives already decoded.
        if "\x00" in scope["path"] or b"%00" in scope["query_string"] or b"\x00" in scope["query_string"]:
            return await JSONResponse({"detail": NUL_MESSAGE}, status_code=400)(scope, receive, send)

        if scope["method"] in ("POST", "PUT", "PATCH", "DELETE") and not _media(scope).startswith(b"multipart/"):
            if _states_too_large(scope):
                return await _too_large()(scope, receive, send)
        if scope["method"] in ("POST", "PUT", "PATCH", "DELETE") and (_is_json(scope) or _media(scope) == b""):
            chunks: list[bytes] = []
            size = 0
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                chunk = message.get("body", b"")
                size += len(chunk)
                if size > MAX_JSON_BODY_BYTES:
                    return await _too_large()(scope, receive, send)
                chunks.append(chunk)
                if not message.get("more_body", False):
                    break
            body = b"".join(chunks)
            try:
                parsed = json.loads(body, parse_constant=_refuse_constant) if body else None
            except _NotFinite:
                return await JSONResponse({"detail": NAN_MESSAGE}, status_code=400)(scope, receive, send)
            except ValueError:
                parsed = None  # not valid JSON: the framework answers that, as it always has
            if _has_nul(parsed):
                return await JSONResponse({"detail": NUL_MESSAGE}, status_code=400)(scope, receive, send)

            sent = False

            async def replay():
                nonlocal sent
                if not sent:
                    sent = True
                    return {"type": "http.request", "body": body, "more_body": False}
                return await receive()

            return await self.app(scope, replay, send)

        return await self.app(scope, receive, send)
