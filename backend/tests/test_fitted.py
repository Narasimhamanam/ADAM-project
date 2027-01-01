"""Stored fits must match the code and data, and pages must not train models on request."""
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.ml import fitted, performance, subject_predictions
from app.ml.data_loader import load_dataset_df
from app.ml.longitudinal import LongitudinalTrajectoryService
from app.research import causal_audit

REBUILD = "Run: python -m app.research.build_fitted"


@pytest.mark.parametrize("name,sources", [
    ("held_out", subject_predictions.SOURCES),
    ("causal", causal_audit.SOURCES),
    ("performance_full_cohort", performance.RECORDED_SOURCES),
    ("performance_paper_reconstructed", performance.RECORDED_SOURCES),
])
def test_stored_fit_is_current(name, sources):
    assert fitted.load(name, fitted.source_key(*sources)), REBUILD
    assert fitted.load(name, "different code or data") is None


def test_stored_held_out_scores_match_a_fresh_fit():
    df = load_dataset_df()
    fresh, stored = subject_predictions.fit_held_out(df), subject_predictions.subject_held_out(df)
    assert fresh.fold == stored.fold and fresh.features == stored.features
    ids = df["Sample ID"]
    np.testing.assert_allclose([fresh.probabilities[i] for i in ids], [stored.probabilities[i] for i in ids], atol=1e-6)


def test_timeline_scores_are_held_out_and_agree_with_the_profile():
    df = load_dataset_df()
    held = subject_predictions.subject_held_out_predictions(df)
    service = LongitudinalTrajectoryService()
    for subject in ("CH1-011", df["study_id"].iloc[-1]):
        out = service.get_subject_trajectory(subject, include_shap=False)
        assert out["model_version"] == "xgboost_subject_held_out_v1"
        for visit in out["observations"]:
            assert visit["ad_probability"] == pytest.approx(held[visit["sample_id"]], abs=1e-4)


def test_pages_do_not_train_models(monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("A page request trained a model")
    subject_predictions._CACHE.clear()
    from app.routers import causal
    causal._load.cache_clear()
    monkeypatch.setattr(subject_predictions, "get_model_instance", refuse)
    monkeypatch.setattr(causal_audit, "get_model_instance", refuse)
    client = TestClient(app)
    for path in ("/trajectory/subjects/CH1-011?include_shap=false", "/research/digital-twin/ADAM1_BASELINE/CH1-011",
                 "/research/causal/audit", "/research/causal/sample/DC054"):
        assert client.get("/api" + path).status_code == 200, path
