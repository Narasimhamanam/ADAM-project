"""Tests never contact PubMed unless they opt in."""
import os

os.environ.setdefault("AIRA_LIVE_PUBMED", "false")

import pytest  # noqa: E402  the variable above must be set before the app is imported


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    from app.core.access import limiter
    limiter.clear()
