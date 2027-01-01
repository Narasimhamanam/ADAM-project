"""A score from a model that was fitted with the same participant looks better than it should.
Every single-sample prediction therefore says whether that participant was in the fitting data."""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.ml.predict_service import get_cached_split

client = TestClient(app)


@pytest.fixture(scope="module")
def samples():
    split = get_cached_split(seed=42)
    return {True: split["train_sample_ids"][0], False: split["test_sample_ids"][0]}


@pytest.mark.parametrize("fitted", [True, False])
def test_prediction_says_if_the_model_was_fitted_with_this_participant(samples, fitted):
    reply = client.post("/api/ml/predict", json={"model_name": "xgboost", "sample_id": samples[fitted]})
    assert reply.status_code == 200
    assert reply.json()["fitted_with_participant"] is fitted


@pytest.mark.parametrize("fitted", [True, False])
def test_workflow_says_the_same(samples, fitted):
    reply = client.post("/api/ml/workflow/execute", json={"sample_id": samples[fitted]})
    assert reply.status_code == 200
    assert reply.json()["fitted_with_participant"] is fitted


def test_a_typed_in_profile_belongs_to_no_participant():
    reply = client.post("/api/ml/predict", json={"model_name": "xgboost", "features": {"age": 80}})
    assert reply.status_code == 200
    assert reply.json()["fitted_with_participant"] is None
