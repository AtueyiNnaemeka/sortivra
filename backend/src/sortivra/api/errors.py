"""Consistent API error envelope: {"error": {code, message, fields?}, "request_id"} (PRD 10.3)."""

import logging
from uuid import uuid4

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("sortivra.api")

STATUS_CODES = {
    400: "BAD_REQUEST",
    404: "NOT_FOUND",
    413: "FILE_TOO_LARGE",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
    503: "INDEX_NOT_READY",
    500: "INTERNAL_ERROR",
}


class ApiError(Exception):
    """Raised by routes; rendered as the error envelope."""

    def __init__(self, status: int, code: str, message: str, fields: list[dict[str, str]] | None = None) -> None:
        super().__init__(message)
        self.status, self.code, self.message, self.fields = status, code, message, fields


def request_id_of(request: Request) -> str:
    """Return the per-request ID in O(1) time and space."""
    return getattr(request.state, "request_id", None) or str(uuid4())


def error_response(
    request: Request, status: int, code: str, message: str, fields: list[dict[str, str]] | None = None
) -> JSONResponse:
    """Create a safe error response in O(f) time and space."""
    error: dict[str, object] = {"code": code, "message": message}
    if fields:
        error["fields"] = fields
    rid = request_id_of(request)
    return JSONResponse(status_code=status, content={"error": error, "request_id": rid}, headers={"X-Request-ID": rid})


def _plain(issue: dict) -> str:
    kind, ctx = issue["type"], issue.get("ctx", {})
    if kind == "less_than_equal":
        return f"must be <= {ctx['le']}"
    if kind == "greater_than_equal":
        return f"must be >= {ctx['ge']}"
    if kind == "too_long":
        return f"has too many items (maximum {ctx['max_length']})"
    if kind == "too_short":
        return f"needs at least {ctx['min_length']} characters or items"
    if kind == "missing":
        return "is required"
    return str(issue["msg"]).removeprefix("Value error, ")


async def api_error_handler(request: Request, error: ApiError) -> JSONResponse:
    return error_response(request, error.status, error.code, error.message, error.fields)


async def validation_error_handler(request: Request, error: RequestValidationError) -> JSONResponse:
    fields = [
        {"field": ".".join(str(part) for part in issue["loc"][1:]) or "body", "message": _plain(issue)}
        for issue in error.errors()
    ]
    issue, first = error.errors()[0], fields[0]
    message = first["message"] if issue["type"] == "value_error" else f"{first['field']} {first['message']}"
    return error_response(request, 422, "VALIDATION_ERROR", message, fields)


async def http_error_handler(request: Request, error: StarletteHTTPException) -> JSONResponse:
    code = STATUS_CODES.get(error.status_code, "BAD_REQUEST" if error.status_code < 500 else "INTERNAL_ERROR")
    return error_response(
        request, error.status_code, code, "Resource not found" if error.status_code == 404 else str(error.detail)
    )


async def unhandled_error(request: Request, error: Exception) -> JSONResponse:
    """Log with the request ID; never leak the stack trace to the client."""
    logger.error("unhandled error request_id=%s", request_id_of(request), exc_info=error)
    return error_response(request, 500, "INTERNAL_ERROR", "The search service encountered an unexpected error")
