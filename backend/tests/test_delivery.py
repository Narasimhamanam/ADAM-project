"""How responses reach the browser: compression, caching and readable headers."""
import pytest
from fastapi.testclient import TestClient

from app.main import app

GZIP = {"Accept-Encoding": "gzip"}


@pytest.fixture(scope="module")
def client():
    return TestClient(app)


def test_json_lists_are_compressed(client):
    reply = client.get("/api/trajectory/subjects", headers=GZIP)
    assert reply.headers["content-encoding"] == "gzip"
    assert int(reply.headers["content-length"]) < len(reply.content) / 5


def test_streamed_answers_are_not_compressed_so_each_part_arrives_at_once(client):
    with client.stream("POST", "/api/ai/answers/stream", headers=GZIP, json={"question": "hello"}) as reply:
        reply.read()
        assert reply.status_code == 200
        assert "content-encoding" not in reply.headers


@pytest.mark.parametrize("path, expected", [
    ("/api/research/rigor", "public, max-age=3600, stale-while-revalidate=86400"),
    ("/api/research/nested-comparison", "public, max-age=3600, stale-while-revalidate=86400"),
    ("/api/trajectory/subjects", "public, max-age=300, stale-while-revalidate=3600"),
    ("/api/ml/samples?limit=1", "public, max-age=300, stale-while-revalidate=3600"),
    ("/api/health/live", "no-store"),
])
def test_cache_lifetime_matches_how_often_the_data_changes(client, path, expected):
    assert client.get(path).headers["cache-control"] == expected


def test_failures_are_never_cached(client):
    reply = client.get("/api/samples/NOPE")
    assert reply.status_code == 404
    assert reply.headers["cache-control"] == "no-store"


def test_a_route_can_still_set_its_own_cache_rule(client):
    with client.stream("POST", "/api/ai/answers/stream", json={"question": "hello"}) as reply:
        reply.read()
        assert reply.headers["cache-control"] == "no-store"


def test_browser_on_another_host_can_read_the_file_name_and_wait_time(client):
    origin = {"Origin": "http://localhost:3000"}
    exposed = client.get("/api/health/live", headers=origin).headers["access-control-expose-headers"]
    assert {"Content-Disposition", "Retry-After"} <= {name.strip() for name in exposed.split(",")}
