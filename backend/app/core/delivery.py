"""How replies travel to the browser: compressed, and with an explicit cache lifetime."""
from starlette.middleware.gzip import GZipMiddleware

# Recorded results change only when a new version is released.
RECORDED = "public, max-age=3600, stale-while-revalidate=86400"
# Cohort records are read from files that ship with the release, but may be corrected sooner.
COHORT = "public, max-age=300, stale-while-revalidate=3600"

_LIFETIMES = (
    ("/research/rigor", RECORDED),
    ("/research/nested-comparison", RECORDED),
    ("/research/datasets", RECORDED),
    ("/research/integrity", RECORDED),
    ("/research/causal/audit", RECORDED),
    ("/research/causal/literature", RECORDED),
    ("/trajectory/evaluation", RECORDED),
    ("/trajectory/capabilities", RECORDED),
    ("/research/causal/sample/", COHORT),
    ("/research/digital-twin/", COHORT),
    ("/trajectory/subjects", COHORT),
    ("/ml/samples", COHORT),
    ("/samples", COHORT),
)


def cache_rule(method: str, path: str, status: int) -> str:
    """Anything not listed, and every failure, is fetched again each time."""
    if method in ("GET", "HEAD") and status == 200:
        for prefix, rule in _LIFETIMES:
            if path.startswith(prefix):
                return rule
    return "no-store"


class CompressReplies(GZipMiddleware):
    """Gzip everything except streamed answers, which must reach the reader part by part."""

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].endswith("/stream"):
            await self.app(scope, receive, send)
        else:
            await super().__call__(scope, receive, send)
