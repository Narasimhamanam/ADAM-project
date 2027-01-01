"""Download the ADAM topic literature from PubMed into the AIRA staging schema.

Resumable. Covers the four topics in Table 1 of the ADAM-1 paper up to a cutoff date. It is a new
harvest, not the authors' archive, so its counts are reported separately from their 76,751.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import hashlib
import json
from pathlib import Path
import sys

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
from app.rag.pubmed import TOPICS, fetch, search  # noqa: E402

CAP = 9999  # PubMed returns at most this many identifiers for one search.


def identifiers(client, query, start, end):
    """Split the date range until every slice fits under the cap, so nothing is truncated."""
    term = f'{query} AND hasabstract AND {start:%Y/%m/%d}:{end:%Y/%m/%d}[edat]'
    count, ids = search(client, term, retmax=CAP)
    if count <= CAP:
        if len(ids) != count:
            raise ValueError(f"expected {count} identifiers, received {len(ids)}")
        return set(ids)
    if start == end:
        raise ValueError(f"more than {CAP} records on {start}")
    middle = start + (end - start) // 2
    return (identifiers(client, query, start, middle)
            | identifiers(client, query, middle + timedelta(days=1), end))


def harvest(output, version, cutoff, rights_reference, topics=TOPICS, client=None, batch=200, workers=6):
    if not rights_reference.strip() or not version.strip():
        raise ValueError("a version and a rights reference are required")
    out = Path(output)
    parts = out / "parts"
    parts.mkdir(parents=True, exist_ok=True)
    client = client or httpx.Client(timeout=120)
    plan = out / "identifiers.json"
    request = dict(topics=dict(topics), cutoff=cutoff.isoformat())
    if plan.exists():
        saved = json.loads(plan.read_text())
        if saved["request"] != request:
            raise ValueError("this folder holds a different harvest; choose a new one")
    else:
        found = {name: sorted(identifiers(client, query, date(1900, 1, 1), cutoff), key=int)
                 for name, query in topics.items()}
        saved = dict(request=request, captured_on=date.today().isoformat(), topics=found)
        plan.write_text(json.dumps(saved))
    wanted = sorted({i for ids in saved["topics"].values() for i in ids}, key=int)
    batches = [wanted[i:i + batch] for i in range(0, len(wanted), batch)]

    def download(item):
        number, ids = item
        path = parts / f"{number:05}.jsonl"
        if not path.exists():
            rows = fetch(client, ids)
            temp = path.with_suffix(".tmp")
            temp.write_text("".join(json.dumps(r, ensure_ascii=False, sort_keys=True) + "\n" for r in rows),
                            encoding="utf-8", newline="\n")
            temp.replace(path)
        if number % 50 == 0:
            print(f"{number + 1}/{len(batches)} batches", file=sys.stderr, flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(download, enumerate(batches)))

    kept, retracted, digest = set(), 0, hashlib.sha256()
    with (out / "source.jsonl").open("wb") as sink:
        for number in range(len(batches)):
            for line in (parts / f"{number:05}.jsonl").read_text(encoding="utf-8").split("\n"):
                row = json.loads(line) if line else {}
                if "retracted" in row:
                    retracted += 1
                elif row.get("abstract") and row["source_id"] not in kept:
                    kept.add(row["source_id"])
                    sink.write(line.encode() + b"\n")
                    digest.update(line.encode() + b"\n")
    manifest = dict(
        version=version, source="NCBI PubMed E-utilities", rights_reference=rights_reference,
        sha256=digest.hexdigest(), records=len(kept), snapshot_kind="new_query_export_not_original_adam_2024",
        captured_on=saved["captured_on"], cutoff=cutoff.isoformat(), queries=dict(topics),
        topic_counts={k: len(v) for k, v in saved["topics"].items()}, requested=len(wanted),
        excluded_retracted=retracted, not_returned_or_without_abstract=len(wanted) - len(kept) - retracted)
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output")
    parser.add_argument("--version", required=True)
    parser.add_argument("--cutoff", type=date.fromisoformat, default=date(2024, 10, 31))
    parser.add_argument("--rights-reference", required=True)
    print(json.dumps(harvest(**vars(parser.parse_args())), sort_keys=True))
