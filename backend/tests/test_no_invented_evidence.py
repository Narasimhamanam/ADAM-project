"""Reports must never show a default score, a fixed risk verdict or an unverified citation."""
import re
from pathlib import Path

import pytest

from app.agents.aira_agents import AIRACoordinator
from app.rag.literature_store import PUBMED_CORPUS_RAW

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.asyncio
async def test_synthesis_follows_each_samples_own_prediction():
    """A high and a low scoring sample must not receive the same verdict."""
    from app.routers.ml import predict_risk
    from app.schemas.ml import PredictRequest
    from app.ml.data_loader import load_dataset_df
    seen = {}
    for sample_id in load_dataset_df()["Sample ID"].astype(str):
        prediction = await predict_risk(PredictRequest(model_name="xgboost", sample_id=sample_id))
        seen.setdefault(prediction.risk_level, sample_id)
        if {"High Risk", "Low Risk"} <= set(seen):
            break
    for level in ("High Risk", "Low Risk"):
        result = await AIRACoordinator().run_workflow("all", "assess", {"sample_id": seen[level]})
        assert level in result["final_synthesis"]
        assert "low-risk" not in result["diagnostic_assessment"]
        known = {d["pmid"] for d in PUBMED_CORPUS_RAW}
        assert all(c["pmid"] in known for c in result["citations"])


@pytest.mark.asyncio
async def test_failed_prediction_is_reported_as_unavailable(monkeypatch):
    async def fail(*args, **kwargs):
        raise RuntimeError("model offline")
    monkeypatch.setattr("app.routers.ml.predict_risk", fail)
    result = await AIRACoordinator().run_workflow("all", "assess", {"sample_id": "FB100"})
    classification = result["structured_agents"]["classification"]
    assert classification["predicted_probability"] is None
    assert classification["predicted_risk_level"] == "Unavailable"
    assert "%" not in result["final_synthesis"]


def test_application_source_contains_no_hardcoded_pmc_citations():
    """Literature identifiers come from the verified corpus, never from component defaults."""
    sources = [*(ROOT / "backend/app/agents").rglob("*.py"), *(ROOT / "frontend/src/components/reports").rglob("*.jsx"),
               *(ROOT / "frontend/src/pages").rglob("*.jsx")]
    assert len(sources) > 10
    for path in sources:
        text = path.read_text(encoding="utf-8")
        assert not re.search(r"PMC\d{6,}", text), path
        assert "'6.0" not in text and '"6.0%"' not in text, path
