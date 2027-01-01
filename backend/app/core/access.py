"""Access rules for a public demo: an admin token, and per-visitor limits on costly routes.

Limits live in process memory, which suits the single worker in render.yaml.
Several workers would each count on their own.
"""
from __future__ import annotations

import math
import secrets
import time
from collections import deque
from typing import Callable, NamedTuple, Optional

from fastapi import Header, HTTPException, Request, status

from app.config import get_settings

WINDOW_SECONDS = 60


class Limit(NamedTuple):
    """Requests allowed in any 60 seconds."""
    per_visitor: int
    overall: int


# Generous enough for a class sharing one network address.
LIMITS = {
    "answers": Limit(per_visitor=30, overall=120),
    "predictions": Limit(per_visitor=120, overall=300),
    "training": Limit(per_visitor=3, overall=6),
}


def check_admin_token(supplied: Optional[str]) -> None:
    expected = get_settings().admin_token.strip()
    if not expected:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Administrative actions are switched off on this server.")
    if not secrets.compare_digest((supplied or "").encode(), expected.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "A valid X-Admin-Token header is required.")


async def require_admin(x_admin_token: Optional[str] = Header(default=None)) -> None:
    check_admin_token(x_admin_token)


class RateLimiter:
    """Sliding window. Only admitted requests are stored, so memory is bounded by the overall limits."""

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self._clock = clock
        self._admitted: dict[str, deque[tuple[float, str]]] = {}

    def wait(self, group: str, visitor: str, limit: Limit) -> int:
        """Admit the request and return 0, or return the seconds until one would be admitted."""
        now = self._clock()
        admitted = self._admitted.setdefault(group, deque())
        while admitted and now - admitted[0][0] >= WINDOW_SECONDS:
            admitted.popleft()
        own = [at for at, name in admitted if name == visitor]
        if len(own) < limit.per_visitor and len(admitted) < limit.overall:
            admitted.append((now, visitor))
            return 0
        blocking = own if len(own) >= limit.per_visitor else [at for at, _ in admitted]
        oldest = blocking[0] if blocking else now
        return max(1, math.ceil(oldest + WINDOW_SECONDS - now))

    def clear(self) -> None:
        self._admitted.clear()

    def __len__(self) -> int:
        return sum(map(len, self._admitted.values()))


limiter = RateLimiter()


def _visitor(request: Request) -> str:
    # Behind a proxy every socket has the proxy's address. The header can be forged,
    # which is why each group also has an overall limit.
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return forwarded or (request.client.host if request.client else "unknown")


def limited(group: str):
    """Dependency that answers 429 once a visitor, or everyone together, passes the group's limit."""
    async def check(request: Request) -> None:
        seconds = limiter.wait(group, _visitor(request), LIMITS[group])
        if seconds:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                f"Too many requests. Try again in {seconds} seconds.",
                headers={"Retry-After": str(seconds)},
            )
    return check
