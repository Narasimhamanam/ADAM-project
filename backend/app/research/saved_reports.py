"""Reading the recorded analysis files. It needs no modelling library, so the API can start without one."""
import json
from pathlib import Path
from typing import Any, Dict, Optional

ARTIFACT_DIR = str(Path(__file__).parent / "artifacts")
ARTIFACT_PATH = str(Path(ARTIFACT_DIR) / "rigor_report.json")


def load_report(path: str = ARTIFACT_PATH) -> Optional[Dict[str, Any]]:
    """The recorded report, or None when it has not been generated."""
    try:
        return json.loads(Path(path).read_text("utf-8"))
    except FileNotFoundError:
        return None


def load_named(name: str) -> Optional[Dict[str, Any]]:
    return load_report(str(Path(ARTIFACT_DIR) / name))


def rigor_with_validation() -> Optional[Dict[str, Any]]:
    """The reliability report together with the repeated splits and the outside cohort."""
    report = load_report()
    if report is None:
        return None
    repeated = load_named("repeated_summary.json")
    if repeated is not None:
        report["repeated"] = {key: repeated[key] for key in (
            "config", "summary", "paired_coverage_deltas", "risk_coverage")}
    report["validation_status"] = load_named("validation_status.json")
    external = load_named("alzbiom_summary.json")
    if external is not None:
        report["alzbiom"] = external
    return report
