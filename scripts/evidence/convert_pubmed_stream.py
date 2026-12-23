"""Convert an offline pubmed-stream 0.4.3 export into the AIRA staging schema."""
import argparse
from datetime import date
import hashlib
import json
from pathlib import Path
import re

UPSTREAM = "https://github.com/melhzy/pubmed-stream"
EXPORT_VERSION = "0.4.3"
FILE = re.compile(r"(?:PMC(?:ID)?|PMID)[1-9]\d*\.json", re.I)
DOI = re.compile(r"10\.\d{4,9}/\S+", re.I)


def _identifier(value, prefix=""):
    value = str(value or "").upper()
    if value and not re.fullmatch(prefix + r"[1-9]\d*", value):
        raise ValueError("invalid source identifier")
    return value


def _load(path):
    raw = path.read_bytes()
    article = json.loads(raw)
    if not isinstance(article, dict) or not isinstance(article.get("metadata"), dict):
        raise ValueError(f"missing article metadata: {path.name}")
    meta = article["metadata"]
    pmid = _identifier(meta.get("pmid") or article.get("pmid"))
    pmcid = _identifier(meta.get("pmcid") or article.get("pmcid"), "PMC")
    if not pmid and not pmcid:
        raise ValueError(f"missing article identifier: {path.name}")
    for outer, normalized, prefix in (
        (article.get("pmid"), pmid, ""), (article.get("pmcid"), pmcid, "PMC"),
    ):
        if outer and normalized != _identifier(outer, prefix):
            raise ValueError(f"conflicting article identifier: {path.name}")
    return raw, meta, pmid, pmcid


def _text(meta, key):
    value = meta.get(key)
    return value.strip() if isinstance(value, str) else ""


def _date(meta):
    year, month, day = [str(meta.get(k) or "") for k in ("year", "month", "day")]
    if not re.fullmatch(r"\d{4}", year) or year == "0000":
        return ""
    if month.isdigit() and 1 <= int(month) <= 12:
        if day.isdigit():
            try:
                return date(int(year), int(month), int(day)).isoformat()
            except ValueError:
                pass
        return f"{year}-{int(month):02}"
    return year


def convert(input_dir, output_dir, version, captured_on, queries, rights_reference, include_abstracts=False):
    """Export one deterministic document per linked identity; never import upstream full text."""
    if not version.strip() or not rights_reference.strip() or any(not q.strip() for q in queries) or not queries:
        raise ValueError("version, search queries, and reviewed rights reference are required")
    captured_on = date.fromisoformat(captured_on).isoformat()
    base = Path(input_dir).resolve()
    paths = sorted(p for p in base.rglob("*.json") if FILE.fullmatch(p.name))
    if not paths:
        raise ValueError("no pubmed-stream article JSON files found")
    pmc_to_pubmed, pubmed_to_pmc, input_hashes = {}, {}, {}
    for path in paths:
        raw, _, pmid, pmcid = _load(path)
        input_hashes[path] = hashlib.sha256(raw).hexdigest()
        if not pmid or not pmcid:
            continue
        if pmc_to_pubmed.setdefault(pmcid, pmid) != pmid or pubmed_to_pmc.setdefault(pmid, pmcid) != pmcid:
            raise ValueError("conflicting PMID/PMCID crosswalk")

    # Use one intact source record. Prefer a rights-reviewed abstract, then complete metadata.
    docs, excluded, duplicate_rows = {}, set(), 0
    seen = set()
    for path in paths:
        raw, meta, pmid, pmcid = _load(path)
        if hashlib.sha256(raw).hexdigest() != input_hashes[path]:
            raise ValueError("article export changed during conversion")
        pmid = pmid or pmc_to_pubmed.get(pmcid)
        doc = f"PMID:{pmid}" if pmid else f"PMCID:{pmcid}"
        duplicate_rows += doc in seen
        seen.add(doc)
        types = meta.get("publication_types") or meta.get("pub_types") or []
        types = {str(t).strip().casefold() for t in types} if isinstance(types, list) else set()
        if meta.get("is_retracted") is True or types & {"retracted publication", "retraction of publication"}:
            excluded.add(doc)
        title = _text(meta, "title")
        if not title:
            continue
        provenance = (
            f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/" if pmid
            else f"https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/"
        )
        row = {"source_id": doc, "title": title, "provenance": provenance}
        if pmid:
            row["pmid"] = pmid
        doi = _text(meta, "doi")
        if DOI.fullmatch(doi):
            row["doi"] = doi
        publication_date = _date(meta)
        if publication_date:
            row["publication_date"] = publication_date
        abstract = _text(meta, "abstract") if include_abstracts else ""
        if abstract:
            row["abstract"] = abstract
        rank = (bool(abstract), bool(pmid), len(row), len(abstract), json.dumps(row, sort_keys=True))
        if doc not in docs or rank > docs[doc][0]:
            docs[doc] = rank, row

    eligible = sorted(docs.keys() - excluded)
    if not eligible:
        raise ValueError("no eligible records after filtering")
    output = Path(output_dir)
    # An existing version is immutable; interrupted output should be inspected and rebuilt separately.
    output.mkdir(parents=True, exist_ok=False)
    source = output / "source.jsonl"
    with source.open("w", encoding="utf-8", newline="\n") as fp:
        for doc in eligible:
            fp.write(json.dumps(docs[doc][1], ensure_ascii=False, sort_keys=True) + "\n")
    with source.open("rb") as fp:
        checksum = hashlib.file_digest(fp, "sha256").hexdigest()
    with_abstract = sum("abstract" in docs[doc][1] for doc in eligible)
    manifest = {
        "version": version, "source": f"{UPSTREAM} v{EXPORT_VERSION} export",
        "rights_reference": rights_reference, "sha256": checksum, "records": len(eligible),
        "snapshot_kind": "new_query_export_not_original_adam_2024",
        "captured_on": captured_on, "queries": queries,
        "input_sha256": hashlib.sha256(json.dumps(
            [(str(p.relative_to(base)), input_hashes[p]) for p in paths],
            separators=(",", ":"),
        ).encode()).hexdigest(),
        "input_files": len(paths), "duplicate_rows": duplicate_rows,
        "excluded_flagged_retractions": len(excluded),
        "excluded_missing_title": len(seen - docs.keys() - excluded),
        "abstract_records": with_abstract, "title_only_records": len(eligible) - with_abstract,
        "full_text_records": 0,
    }
    (output / "manifest.json").write_text(
        json.dumps(manifest, sort_keys=True, indent=2) + "\n", encoding="utf-8"
    )
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("input_dir", "output_dir"):
        parser.add_argument(name)
    parser.add_argument("--version", required=True)
    parser.add_argument("--captured-on", required=True)
    parser.add_argument("--query", dest="queries", action="append", required=True)
    parser.add_argument("--rights-reference", required=True)
    parser.add_argument("--include-abstracts", action="store_true",
                        help="Enable only after rights review expressly covers storing/serving abstracts.")
    print(json.dumps(convert(**vars(parser.parse_args())), sort_keys=True))
