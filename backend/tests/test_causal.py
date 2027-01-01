import json

import numpy as np
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.ml.data_loader import load_dataset_df
from app.ml.diversity import get_taxa_columns
from app.research.causal_audit import Audit, NOTICE
from app.research.run_causal_audit import save
from app.research.subject_conformal import run_subject_benchmark, subject_folds
from app.routers.causal import router, engine


def assert_close(a, b):
    if isinstance(a, dict):
        assert a.keys() == b.keys()
        for key in a:
            assert_close(a[key], b[key])
    elif isinstance(a, (list, tuple)):
        assert len(a) == len(b)
        for x, y in zip(a, b):
            assert_close(x, y)
    elif isinstance(a, float):
        assert a == pytest.approx(b, abs=1e-6)
    else:
        assert a == b


@pytest.fixture(scope="module")
def audit():
    return engine()


def test_disjoint_and_complete(audit):
    df = load_dataset_df()
    for subjects in (df.study_id.to_numpy(), df.study_id.unique()):
        folds = subject_folds(subjects)
        assert np.all(np.sum([f.test for f in folds], axis=0) == 1)
        for fold in folds:
            a, b, c = (set(subjects[m]) for m in (fold.fit, fold.calibration, fold.test))
            assert not (a & b or a & c or b & c)
            assert a | b | c == set(subjects)
    assert len(audit.ids) == 335


def test_registry_and_raw_parity(audit):
    df = load_dataset_df()
    taxa = {n for n, k in audit.groups.items() if k == "taxon"}
    assert len(taxa) == 940 and taxa == set(get_taxa_columns(df))
    assert all(audit.groups[n] == "proxy" for n in ("PPI", "Seizure Medications", "polypharm5"))
    assert audit.groups["COPD"] == "core"
    baseline = run_subject_benchmark(df, ["subject_conformal"])["results"]["subject_conformal"]
    raw = audit.report["benchmark"]["raw"]
    for key in ("f1", "roc_auc", "subject_simultaneous_coverage", "singleton_rate", "singleton_error_rate"):
        assert raw[key] == baseline[key]
    assert raw["thresholds"] == baseline["fold_thresholds"]


def test_determinism(audit, tmp_path):
    fresh = Audit()
    skip = {"software"}  # Library and Python versions describe the machine that fitted the models.
    assert_close({k: v for k, v in fresh.report.items() if k not in skip},
                 {k: v for k, v in audit.report.items() if k not in skip})
    for name in ("raw", "excluded"):
        np.testing.assert_allclose(fresh.shap[name], audit.shap[name], atol=1e-5)
    row = audit.effects[0]
    assert_close(fresh.simulate(audit.ids[0], row["feature"], 0.0), audit.simulate(audit.ids[0], row["feature"], 0.0))
    path = tmp_path / "causal-audit.json"
    save(audit.report, path)
    assert json.loads(path.read_text()) == audit.report
    with pytest.raises(ValueError):
        save(audit.report, tmp_path / "baseline.json")


def test_routes(audit, monkeypatch):
    monkeypatch.delenv("AIRA_READ_DSN", raising=False)
    app = FastAPI()
    app.include_router(router, prefix="/api")
    client = TestClient(app)
    url = "/api/research/causal"
    sid = audit.ids[0]
    assert client.get(url+"/audit").json()["subjects"] == 102
    assert client.get(url+"/sample/missing").status_code == 404
    rows = client.get(url+"/sample/"+sid).json()["rows"]
    assert rows[0]["raw_shap"] is not None
    body = dict(sample_id=sid, feature="PPI", value=1)
    res = client.post(url+"/counterfactual", json=body).json()
    assert res["predictions"]["excluded"]["shift"] == 0 and not res["calibrated"]
    for bad in [2, -1, .5, "NaN", "Infinity", True]:
        response = client.post(url+"/counterfactual", json=dict(body, value=bad))
        assert response.status_code == 422 and response.json()["disclaimer"] == NOTICE
    for bad in [np.nan, np.inf, -np.inf]:
        with pytest.raises(ValueError):
            audit.simulate(sid, "PPI", bad)
    res = client.post(url+"/explain", json=dict(sample_id=sid)).json()
    assert res["sources"] == [] and res["groups"]["taxon"] and res["groups"]["proxy"]


def test_registry_order_and_composition(audit):
    from app.research.causal_audit import registry
    assert registry(load_dataset_df().iloc[:, ::-1]) == audit.groups
    sid = audit.ids[0]
    taxon = audit.effects[0]["feature"]
    result = audit.simulate(sid, taxon, 0)
    assert all(0 <= r["after"] <= 1 for r in result["predictions"].values())
    for name in ["study_id", "Alzheimers", "Sample ID"]:
        with pytest.raises(ValueError):
            audit.simulate(sid, name, 0)


def test_pgvector_verified_only(monkeypatch):
    import os
    import psycopg2
    from app.rag.causal_index import build, search, verified
    dsn = os.getenv("AIRA_TEST_DSN")
    if not dsn:
        pytest.skip("requires a disposable pgvector database")
    with psycopg2.connect(dsn) as conn, conn.cursor() as cur:
        cur.execute("CREATE EXTENSION IF NOT EXISTS vector")
    build(dsn)
    monkeypatch.setenv("AIRA_READ_DSN", dsn)
    query = "Alzheimer microbiome Faecalibacterium prausnitzii"
    hits = search(query)
    assert hits and all(hit["summary"] == verified()[hit["pmid"]]["abstract"] for hit in hits)
    with psycopg2.connect(dsn) as conn, conn.cursor() as cur:
        cur.execute("UPDATE aira.causal_verified_v1 SET summary='tampered' WHERE pmid=%s", (hits[0]["pmid"],))
    try:
        assert hits[0]["pmid"] not in [hit["pmid"] for hit in search(query)]
    finally:
        build(dsn)


def test_holm_adjustment_and_labels(audit):
    from app.research.causal_effects import holm
    toy = [dict(p_value=p, tag="Nominal-Association") for p in (.01, .04, .03)] + [dict(tag="Insufficient overlap")]
    holm(toy)
    assert [round(e["p_holm"], 6) for e in toy[:3]] == [.03, .06, .06] and "p_holm" not in toy[3]
    assert [e["tag"] for e in toy[:2]] == ["Holm-Significant-Association", "Nominal-Association"]
    for effect in audit.effects:
        assert effect["p_holm"] >= effect["p_value"]
        assert (effect["tag"] == "Holm-Significant-Association") <= (effect["p_holm"] < .05)
