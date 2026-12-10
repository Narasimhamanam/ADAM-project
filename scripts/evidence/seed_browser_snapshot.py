"""Create the synthetic AIRA snapshot used by browser CI; never use for production."""
import hashlib
import json
import os
from pathlib import Path
import sys

from load_postgres import load
from stage_evidence import build


def seed(directory, dsn):
    source = directory / "synthetic.jsonl"
    record = {
        "source_id": "smoke:synthetic:1",
        "title": "Synthetic AIRA browser smoke record",
        "pmid": "999000001",
        "provenance": "test-only placeholder; not a real publication",
        "abstract": "Butyrate is the indexing keyword in this synthetic browser fixture.",
    }
    body = (json.dumps(record) + "\n").encode("utf-8")
    source.write_bytes(body)
    manifest = directory / "manifest.json"
    manifest.write_text(json.dumps({
        "version": "smoke-synthetic-v1",
        "source": "Synthetic browser smoke fixture",
        "rights_reference": "Synthetic fixture authored for test use",
        "records": 1,
        "sha256": hashlib.sha256(body).hexdigest(),
    }), encoding="utf-8")
    staging = directory / "smoke.sqlite"
    build(source, manifest, staging)
    return load(staging, dsn)


if __name__ == "__main__":
    if os.getenv("GITHUB_ACTIONS") != "true":
        raise SystemExit("This fixture entry point requires a disposable Actions PostgreSQL database.")
    print(seed(Path(sys.argv[1]), os.environ["AIRA_IMPORT_DSN"]))
