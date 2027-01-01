"""Stage a rights-reviewed JSONL evidence snapshot locally. No network or patient inputs."""
import argparse
from contextlib import closing
import hashlib
import json
import re
import sqlite3
from pathlib import Path


CHUNK = 2000


def spans(text, size=CHUNK):
    """Yield (offset, passage) without cutting a sentence unless one alone exceeds the size."""
    start = 0
    while len(text) - start > size:
        window = text[start:start + size]
        ends = [m.end() for m in re.finditer(r"[.!?]\s+", window)] or [window.rfind(" ") + 1]
        end = start + (ends[-1] or size)
        yield start, text[start:end]
        start = end
    yield start, text[start:]


def build(source, manifest, output, batch=500):
    if batch < 1:
        raise ValueError("batch must be positive")
    meta = json.loads(Path(manifest).read_text(encoding="utf-8"))
    for key in ("version", "source", "rights_reference", "sha256"):
        if not isinstance(meta.get(key), str) or not meta[key].strip():
            raise ValueError(f"missing manifest {key}")
    if type(meta.get("records")) is not int or meta["records"] < 1:
        raise ValueError("expected a positive source record count")
    with Path(source).open("rb") as stream, closing(sqlite3.connect(output)) as db, db:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest != meta["sha256"]:
            raise ValueError("source checksum mismatch")
        stream.seek(0)
        identity = json.dumps(meta, sort_keys=True)
        db.executescript("""
            CREATE TABLE IF NOT EXISTS progress(identity TEXT PRIMARY KEY, offset INTEGER,
                rows_read INTEGER, ready INTEGER);
            CREATE TABLE IF NOT EXISTS docs(id TEXT PRIMARY KEY, metadata TEXT, fingerprint TEXT);
            CREATE VIRTUAL TABLE IF NOT EXISTS chunks USING fts5(id UNINDEXED,
                doc_id UNINDEXED, field UNINDEXED, start_char UNINDEXED, excerpt);
        """)
        row = db.execute("SELECT identity,offset,rows_read FROM progress").fetchone()
        if row and row[0] != identity:
            raise ValueError("new manifest requires a separate staging database")
        if row:
            stream.seek(row[1])
        else:
            db.execute("INSERT INTO progress VALUES (?,0,0,0)", (identity,))
            db.commit()
        count = row[2] if row else 0
        for line in stream:
            record = json.loads(line)
            allowed = {"source_id","pmid","doi","title","publication_date","study_type",
                       "provenance","authors","journal","abstract","full_text","full_text_rights"}
            if record.keys() - allowed or any(not isinstance(v,str) for v in record.values()):
                raise ValueError(f"invalid literature schema at row {count+1}")
            if not all(record.get(k,"").strip() for k in ("source_id","title","provenance")):
                raise ValueError("missing required bibliographic metadata")
            if record.get("full_text") and not record.get("full_text_rights","").strip():
                raise ValueError("missing full text rights reference")
            doc = record["source_id"]
            fingerprint = hashlib.sha256(json.dumps(record,sort_keys=True).encode()).hexdigest()
            existing = db.execute("SELECT fingerprint FROM docs WHERE id=?", (doc,)).fetchone()
            if existing and existing[0] != fingerprint:
                raise ValueError("conflicting duplicate source identifier")
            if not existing:
                metadata = {k:v for k,v in record.items() if k not in {"abstract","full_text"}}
                db.execute("INSERT INTO docs VALUES (?,?,?)",(doc,json.dumps(metadata),fingerprint))
                for field in ("title","abstract","full_text"):
                    value = record.get(field,"")
                    for start, excerpt in spans(value):
                        if excerpt.strip():
                            chunk = hashlib.sha256(json.dumps([doc,field,start,excerpt]).encode()).hexdigest()
                            db.execute("INSERT INTO chunks VALUES (?,?,?,?,?)",(chunk,doc,field,start,excerpt))
            count += 1
            db.execute("UPDATE progress SET offset=?, rows_read=?", (stream.tell(),count))
            if count % batch == 0:
                db.commit()
        if count != meta["records"]:
            raise ValueError("source row count mismatch")
        db.execute("UPDATE progress SET ready=1")
        return dict(version=meta["version"], source_rows=count,
                    unique_source_ids=db.execute("SELECT count(*) FROM docs").fetchone()[0],
                    with_body=db.execute("SELECT count(DISTINCT doc_id) FROM chunks WHERE field!='title'").fetchone()[0],
                    chunks=db.execute("SELECT count(*) FROM chunks").fetchone()[0])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("source","manifest","output"):
        parser.add_argument(arg)
    print(json.dumps(build(**vars(parser.parse_args())),sort_keys=True))
