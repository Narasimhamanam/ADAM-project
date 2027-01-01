"""Production-facing transport checks run without a literature snapshot."""
import json

import httpx
import pytest

from app.main import app
from app.rag import answering as answers


@pytest.mark.asyncio
@pytest.mark.parametrize("mode", [None, "stale-version"])
async def test_unavailable_index_isolated_across_transports(monkeypatch, mode):
    if mode is None:
        monkeypatch.delenv("AIRA_EVIDENCE_MODE", raising=False)
    else:
        monkeypatch.setenv("AIRA_EVIDENCE_MODE", mode)

    def unexpected(*args, **kwargs):
        pytest.fail("unavailable index used fixture retrieval")

    monkeypatch.setattr(answers, "get_all_articles", unexpected)
    monkeypatch.setattr(answers, "search_literature", unexpected)
    payload = {"question": "Which paper studied amyloid?", "sample_id": "synthetic-only"}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        direct = await client.post("/api/ai/answers", json=payload)
        stream = await client.post("/api/ai/answers/stream", json=payload)
    assert direct.status_code == stream.status_code == 200
    result = direct.json()
    assert result["index_status"] == "unavailable"
    assert result["sources"] == []
    assert "context" not in result
    assert json.loads(stream.text.splitlines()[-1])["result"] == result
