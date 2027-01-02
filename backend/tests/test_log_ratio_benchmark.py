"""Log-ratio inputs in the honest benchmark, built the same way for every model."""
import json

import numpy as np

from app.research import nested_comparison
from app.research.rigor import load_matrix

LOG_RATIO = ("Logistic regression, log-ratio", "Random forest, log-ratio", "XGBoost, log-ratio")


def test_raw_participant_rows_are_visit_means():
    data = load_matrix()
    X, _, ids = nested_comparison.participant_matrix(data, log_ratio=False)
    first = ids[0]
    np.testing.assert_allclose(X[0], data["X"][data["groups"] == first].mean(axis=0))


def test_log_ratio_is_taken_per_visit_then_averaged_and_leaves_health_values_alone():
    data = load_matrix()
    raw, _, ids = nested_comparison.participant_matrix(data, log_ratio=False)
    X, _, same = nested_comparison.participant_matrix(data, log_ratio=True)
    assert list(same) == list(ids)
    taxa, clinical = data["taxa_idx"], data["clin_idx"]
    # Each visit's log-ratios sum to zero, so their mean does too.
    np.testing.assert_allclose(X[:, taxa].sum(axis=1), 0, atol=1e-6)
    np.testing.assert_allclose(X[:, clinical], raw[:, clinical])
    visits = data["X"][data["groups"] == ids[0]][:, taxa]
    closed = np.log(visits / visits.sum(axis=1, keepdims=True) + 1e-6)
    np.testing.assert_allclose(X[0, taxa], (closed - closed.mean(axis=1, keepdims=True)).mean(axis=0))


def test_saved_benchmark_has_every_model_with_log_ratio_inputs():
    saved = json.loads(nested_comparison.ARTIFACT.read_text())
    for name in LOG_RATIO:
        auroc = saved["models"][name]["metrics"]["AUROC"]
        assert 0 <= auroc["value"] <= 1 and auroc["valid_bootstraps"] == 500
    assert "log-ratio" in saved["log_ratio"].lower()


def test_gain_from_log_ratio_is_paired_on_the_same_people():
    saved = json.loads(nested_comparison.ARTIFACT.read_text())
    for name in ("Logistic regression", "Random forest", "XGBoost"):
        gain = saved["log_ratio_minus_raw"][name]["AUROC"]
        expected = saved["models"][f"{name}, log-ratio"]["metrics"]["AUROC"]["value"] - saved["models"][name]["metrics"]["AUROC"]["value"]
        assert abs(gain["value"] - expected) < 1e-12
        assert gain["ci95"][0] <= gain["value"] <= gain["ci95"][1] and gain["valid_bootstraps"] == 500
