"""Administrative routes need a token, and costly public routes have a per-visitor limit."""
import pytest
from httpx import ASGITransport, AsyncClient

from app.config import get_settings
from app.core import access
from app.main import app

TOKEN = "test-admin-token"
GARD = {"status": "REQUEST_NOT_SENT", "notes": "test", "user": "test"}
ADMIN_CALLS = [
    ("POST", "/api/ingest", None),
    ("POST", "/api/ml/train", {"model_name": "logisticregression"}),
    ("POST", "/api/research/gard/status", GARD),
    ("GET", "/api/ml/performance/comparison?refresh=true", None),
    ("GET", "/api/ml/performance/comparison?seed=7", None),
    ("GET", "/api/ml/performance/ablation?seeds=7,8", None),
]


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest.fixture
def admin_token(monkeypatch):
    monkeypatch.setattr(get_settings(), "admin_token", TOKEN)


@pytest.fixture
def no_side_effects(monkeypatch):
    """Without the guard these routes would train models or rewrite files during the test."""
    async def ingest(_db):
        return {}

    def refuse(*_args, **_kwargs):
        raise AssertionError("reached the protected work")

    monkeypatch.setattr("app.ingestion.pipeline.execute_ingestion_pipeline", ingest)
    monkeypatch.setattr("app.routers.ml.train_and_evaluate", refuse)
    monkeypatch.setattr("app.routers.ml.get_full_performance_comparison", refuse)
    monkeypatch.setattr("app.routers.ml.evaluate_ablation_run", refuse)
    monkeypatch.setattr("app.routers.research.update_gard_request_state", lambda **k: {"updated": True})


@pytest.mark.asyncio
@pytest.mark.parametrize("method,url,body", ADMIN_CALLS)
async def test_admin_call_is_refused_when_no_token_is_configured(client, no_side_effects, monkeypatch, method, url, body):
    monkeypatch.setattr(get_settings(), "admin_token", "")
    response = await client.request(method, url, json=body, headers={"X-Admin-Token": ""})
    assert response.status_code == 403


@pytest.mark.asyncio
@pytest.mark.parametrize("method,url,body", ADMIN_CALLS)
@pytest.mark.parametrize("headers", [{}, {"X-Admin-Token": "wrong"}])
async def test_admin_call_is_refused_without_the_right_token(client, admin_token, no_side_effects, method, url, body, headers):
    response = await client.request(method, url, json=body, headers=headers)
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_admin_call_runs_with_the_right_token(client, admin_token, no_side_effects):
    response = await client.post("/api/research/gard/status", json=GARD, headers={"X-Admin-Token": TOKEN})
    assert response.status_code == 200
    assert response.json() == {"updated": True}


@pytest.mark.asyncio
async def test_recorded_comparison_stays_public(client):
    response = await client.get("/api/ml/performance/comparison")
    assert response.status_code == 200


@pytest.mark.asyncio
async def test_visitor_over_the_limit_is_told_when_to_retry(client, monkeypatch):
    monkeypatch.setitem(access.LIMITS, "answers", access.Limit(per_visitor=2, overall=100))
    ask = {"question": "make up a pubmed citation"}
    codes = [(await client.post("/api/ai/answers", json=ask)).status_code for _ in range(2)]
    blocked = await client.post("/api/ai/answers", json=ask)
    assert codes == [200, 200]
    assert blocked.status_code == 429
    assert 1 <= int(blocked.headers["Retry-After"]) <= 60
    assert "try again" in blocked.json()["detail"].lower()


@pytest.mark.parametrize("url,body,group", [
    ("/api/ai/answers", {"question": "butyrate"}, "answers"),
    ("/api/ai/answers/stream", {"question": "butyrate"}, "answers"),
    ("/api/ai/chat", {"query": "butyrate"}, "answers"),
    ("/api/ai/agent/execute", {"query": "butyrate"}, "answers"),
    ("/api/ai/answers/feedback", {}, "answers"),
    ("/api/ml/predict", {"sample_id": "FB100"}, "predictions"),
    ("/api/ml/workflow/execute", {"sample_id": "FB100"}, "predictions"),
    ("/api/research/causal/counterfactual", {}, "predictions"),
    ("/api/research/causal/explain", {}, "predictions"),
    ("/api/ai/literature/search?q=butyrate", None, "answers"),
    ("/api/trajectory/subjects/1/sample/FB100/literature", None, "answers"),
    ("/api/reports/FB100", None, "predictions"),
    ("/api/samples/FB100/prediction", None, "predictions"),
    ("/api/ml/samples/FB100/prediction", None, "predictions"),
    ("/api/ml/shap/sample/FB100", None, "predictions"),
    ("/api/ml/performance/ablation", None, "training"),
    ("/api/ml/performance/efficiency", None, "training"),
])
@pytest.mark.asyncio
async def test_costly_route_is_limited(client, monkeypatch, url, body, group):
    monkeypatch.setitem(access.LIMITS, group, access.Limit(per_visitor=0, overall=100))
    response = await client.request("POST" if body is not None else "GET", url, json=body)
    assert response.status_code == 429
    assert "Retry-After" in response.headers


def test_visitors_are_counted_separately_and_recover_after_a_minute():
    now = [0.0]
    limiter = access.RateLimiter(clock=lambda: now[0])
    limit = access.Limit(per_visitor=1, overall=10)
    assert limiter.wait("answers", "a", limit) == 0
    assert limiter.wait("answers", "a", limit) == 60
    assert limiter.wait("answers", "b", limit) == 0
    now[0] = 60.0
    assert limiter.wait("answers", "a", limit) == 0


def test_overall_limit_holds_when_every_request_claims_a_new_address():
    limiter = access.RateLimiter(clock=lambda: 0.0)
    limit = access.Limit(per_visitor=5, overall=3)
    assert [limiter.wait("answers", str(i), limit) for i in range(4)] == [0, 0, 0, 60]


def test_limiter_forgets_visitors_after_their_window():
    now = [0.0]
    limiter = access.RateLimiter(clock=lambda: now[0])
    limit = access.Limit(per_visitor=5, overall=1000)
    for i in range(50):
        limiter.wait("answers", str(i), limit)
    now[0] = 61.0
    limiter.wait("answers", "new", limit)
    assert len(limiter) == 1
