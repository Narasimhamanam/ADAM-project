import hashlib
import json
import os
from pathlib import Path
from uuid import uuid4

import pytest

from app.rag.versioned_evidence import evidence


def test_pg_snapshot_and_excerpts(tmp_path, monkeypatch):
    dsn = os.getenv("AIRA_TEST_DSN")
    if not dsn:
        pytest.skip("requires a disposable PostgreSQL database")
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[2] / "scripts/evidence"))
    from stage_evidence import build
    from load_postgres import load
    version = "synthetic-" + uuid4().hex
    body = "Synthetic traceralpha uptake was measured."
    source, manifest, snapshot = (tmp_path / name for name in ("source","manifest","snapshot"))
    source.write_text(json.dumps(dict(source_id="test-paper",title="Synthetic paper",
        abstract=body,provenance="generated test fixture")),encoding="utf8")
    manifest.write_text(json.dumps(dict(version=version,source="synthetic",rights_reference="test",
        records=1,sha256=hashlib.sha256(source.read_bytes()).hexdigest())),encoding="utf8")
    build(source,manifest,snapshot)
    load(snapshot,dsn)
    monkeypatch.setenv("AIRA_INDEX_VERSION",version)
    monkeypatch.setenv("AIRA_READ_DSN",dsn)
    answer = evidence("compare",["traceralpha","tracerbeta"],None,{})
    assert answer["index_coverage"] == {"documents":1,"chunks":2}
    assert [s["claim"] for s in answer["sources"]] == [body]
    assert "tracerbeta" in answer["explanation"]
    monkeypatch.setenv("AIRA_INDEX_VERSION", version+"-missing")
    assert evidence("traceralpha",[],None,{})["index_status"] == "unavailable"
