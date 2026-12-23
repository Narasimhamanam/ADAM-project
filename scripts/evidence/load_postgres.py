"""Load a completed AIRA staging file into an immutable PostgreSQL lexical index."""
import argparse
import json
import sqlite3
from contextlib import closing
from pathlib import Path

import psycopg2
from psycopg2.extras import execute_values


def load(snapshot, dsn):
    with closing(sqlite3.connect(Path(snapshot).resolve().as_uri() + "?mode=ro", uri=True)) as src:
        src.execute("BEGIN")
        state = src.execute("SELECT identity, rows_read, ready FROM progress").fetchall()
        if len(state) != 1 or state[0][2] != 1:
            raise ValueError("staging import is incomplete")
        manifest = json.loads(state[0][0])
        if state[0][1] != manifest["records"]:
            raise ValueError("source count mismatch")
        version = manifest["version"]
        with closing(psycopg2.connect(dsn)) as dest, dest, dest.cursor() as cur:
            cur.execute("""
                CREATE SCHEMA IF NOT EXISTS aira;
                CREATE TABLE IF NOT EXISTS aira.snapshot (
                    version text PRIMARY KEY, manifest jsonb NOT NULL, docs bigint, chunks bigint);
                CREATE TABLE IF NOT EXISTS aira.document (
                    version text REFERENCES aira.snapshot, id text, metadata jsonb NOT NULL,
                    PRIMARY KEY(version,id));
                CREATE TABLE IF NOT EXISTS aira.chunk (
                    version text, id text, doc_id text, field text, start_char integer,
                    excerpt text NOT NULL,
                    terms tsvector GENERATED ALWAYS AS (to_tsvector('english',excerpt)) STORED,
                    PRIMARY KEY(version,id), FOREIGN KEY(version,doc_id) REFERENCES aira.document);
                CREATE INDEX IF NOT EXISTS chunk_terms ON aira.chunk USING gin(terms);
            """)
            cur.execute("INSERT INTO aira.snapshot(version,manifest) VALUES (%s,%s)", (version,json.dumps(manifest)))
            for table, columns, select in [
                ("document","id,metadata","SELECT id,metadata FROM docs"),
                ("chunk","id,doc_id,field,start_char,excerpt","SELECT id,doc_id,field,start_char,excerpt FROM chunks")
            ]:
                rows = src.execute(select)
                while batch := rows.fetchmany(500):
                    execute_values(cur,f"INSERT INTO aira.{table}(version,{columns}) VALUES %s",
                                   [(version,*row) for row in batch])
                cur.execute(f"SELECT count(*) FROM aira.{table} WHERE version=%s",(version,))
                actual = cur.fetchone()[0]
                expected = src.execute("SELECT count(*) FROM " + ("docs" if table=="document" else "chunks")).fetchone()[0]
                if actual != expected or actual == 0:
                    raise ValueError("staged and destination counts differ or are empty")
                column = "docs" if table=="document" else "chunks"
                cur.execute(f"UPDATE aira.snapshot SET {column}=%s WHERE version=%s",(actual,version))
    return version


if __name__ == "__main__":
    import os
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot")
    args = parser.parse_args()
    print(load(args.snapshot,os.environ["AIRA_IMPORT_DSN"]))
