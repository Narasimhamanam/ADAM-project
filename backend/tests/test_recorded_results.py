"""The website ships recorded results as files. They must match the API and name no participant."""
import json
import re

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.ml.data_loader import load_dataset_df
from app.research.export_recorded import DATASET_FIELDS, DESTINATION, FILES

client = TestClient(app)

ROUTES = {
    "rigor": "/api/research/rigor",
    "nested": "/api/research/nested-comparison",
    "literature": "/api/research/causal/literature",
    "causal": "/api/research/causal/audit",
    "datasets": "/api/research/datasets",
    "integrity": "/api/research/integrity",
    "followup": "/api/trajectory/evaluation",
}


def close(shipped, live, path=""):
    if isinstance(live, dict):
        assert shipped.keys() == live.keys(), path
        for key in live:
            close(shipped[key], live[key], f"{path}/{key}")
    elif isinstance(live, list):
        assert len(shipped) == len(live), path
        for index, pair in enumerate(zip(shipped, live)):
            close(*pair, f"{path}/{index}")
    elif isinstance(live, float):
        assert shipped == pytest.approx(live, rel=1e-6, abs=1e-9), path
    else:
        assert shipped == live, path


def shipped(name):
    return json.loads((DESTINATION / f"{name}.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("name", ROUTES)
def test_shipped_file_matches_the_api(name):
    live = client.get(ROUTES[name]).json()
    if name == "causal":
        # Left out on purpose: participant records, and a 1,044-entry list that no page shows.
        assert live.pop("sample_ids") and live.pop("registry")
    if name == "datasets":
        live = {"datasets": [{field: item.get(field) for field in DATASET_FIELDS} for item in live["datasets"]]}
        baseline = live["datasets"][0]
        baseline["audit_reconciliation_notes"] = baseline["audit_reconciliation_notes"].replace("FB334", "one sample")
    close(shipped(name), live)


def test_every_shipped_file_is_checked():
    assert {path.stem for path in DESTINATION.glob("*.json")} == set(FILES) == {*ROUTES, "summary"}


def test_summary_repeats_the_reports_it_comes_from():
    summary, rigor = shipped("summary"), shipped("rigor")
    score = rigor["repeated"]["summary"]["full_subject"]["subject_auc_repeat_averaged_probability"]
    assert summary["internal"] == {"auroc": score["estimate"], "ci95": score["ci95"], "participants": 102}
    external = rigor["alzbiom"]
    assert summary["external"] == {"auroc": external["auc"], "ci95": external["auc_ci95"], "participants": external["external_records"]}
    assert summary["cohort"] == {"participants": 102, "visits": 335, "repeat_participants": 75}


def test_no_sample_or_participant_is_named():
    frame = load_dataset_df()
    names = {*frame["Sample ID"].astype(str), *frame["study_id"].astype(str)}
    for path in DESTINATION.glob("*.json"):
        found = names & set(re.findall(r"[A-Za-z0-9-]+", path.read_text(encoding="utf-8")))
        assert not found, f"{path.name} names {sorted(found)[:5]}"
