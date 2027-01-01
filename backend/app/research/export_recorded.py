"""Write recorded, cohort-level results where the website build can pick them up.

    cd backend && python -m app.research.export_recorded

The pages that show these results then work while the API is asleep or unavailable.
Run it again after any research artifact changes: tests/test_recorded_results.py compares the files
with the API and fails if they differ, or if a sample or participant is named.
"""
import json
import re
from pathlib import Path

DESTINATION = Path(__file__).resolve().parents[3] / "frontend" / "src" / "data"


def _causal():
    from app.routers.causal import audit
    # Participant records stay on the API. No page shows the 1,044-entry feature registry.
    return {key: value for key, value in audit().items() if key not in ("sample_ids", "registry")}


DATASET_FIELDS = (
    "dataset_id", "name", "accession", "modalities", "official_url", "access_status", "license_or_dua",
    "enrolled_participants", "downloaded_unique_participants", "audit_reconciliation_notes",
)


def _datasets():
    """The fields the Datasets page shows. One note names a sample, so the name is replaced."""
    from app.ml.data_loader import load_dataset_df
    from app.routers.research import list_datasets

    frame = load_dataset_df()
    names = re.compile(r"\b(%s)\b" % "|".join(map(re.escape, {*frame["Sample ID"].astype(str), *frame["study_id"].astype(str)})))
    tidy = lambda value: names.sub("one sample", value) if isinstance(value, str) else value  # noqa: E731
    return {"datasets": [{field: tidy(item.get(field)) for field in DATASET_FIELDS}
                         for item in list_datasets(None)["datasets"]]}


def _summary(results):
    rigor, external, followup = results["rigor"], results["rigor"]["alzbiom"], results["followup"]
    internal = rigor["repeated"]["summary"]["full_subject"]["subject_auc_repeat_averaged_probability"]
    return {
        "cohort": {"participants": followup["total_subjects"], "visits": followup["total_samples"],
                   "repeat_participants": followup["subjects_with_repeated_samples"]},
        "internal": {"auroc": internal["estimate"], "ci95": internal["ci95"], "participants": followup["total_subjects"]},
        "external": {"auroc": external["auc"], "ci95": external["auc_ci95"], "participants": external["external_records"]},
        "causal": {key: results["causal"]["benchmark"][key]["roc_auc"] for key in ("raw", "excluded")},
        "grouped": rigor["leakage_audit"]["models"]["xgboost"]["auroc_subject_grouped_cv"],
        "nested": {model: data["metrics"]["AUROC"] for model, data in results["nested"]["models"].items()},
    }


def build() -> dict:
    from app.routers import causal, research, trajectory

    results = {
        "rigor": research.get_rigor_report(),
        "nested": research.nested_comparison(),
        "literature": causal.literature(),
        "causal": _causal(),
        "datasets": _datasets(),
        "integrity": research.cohort_integrity(),
        "followup": trajectory.evaluate_cohort().model_dump(mode="json"),
    }
    return {**results, "summary": _summary(results)}


FILES = ("rigor", "nested", "literature", "causal", "datasets", "integrity", "followup", "summary")


def main():
    from fastapi.encoders import jsonable_encoder

    DESTINATION.mkdir(parents=True, exist_ok=True)
    for name, data in build().items():
        path = DESTINATION / f"{name}.json"
        path.write_text(json.dumps(jsonable_encoder(data), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        print(f"{path.name}: {path.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
