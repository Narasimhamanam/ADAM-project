"""Write only a dedicated causal audit artifact."""
import argparse
import json
import os
import tempfile
from pathlib import Path

from .causal_audit import Audit


def save(report, path):
    path = Path(path).absolute()
    if path.name != "causal-audit.json" or "original_adam" in path.resolve().parts:
        raise ValueError("Use a dedicated causal-audit.json destination")
    if path.exists() and json.loads(path.read_text()).get("version") not in ("causal-v1", "causal-v2"):
        raise ValueError("Refusing unrelated artifact")
    payload = json.dumps(report, allow_nan=False, indent=2)
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", delete=False) as out:
        out.write(payload)
    os.replace(out.name, path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", default="causal-audit.json")
    report = Audit().report
    save(report, parser.parse_args().output)
    print(report["disclaimer"], report["dataset_sha256"], report["benchmark"])
