"""Load a completed AIRA staging file into an immutable PostgreSQL lexical index."""
import argparse
import json
import sqlite3
from contextlib import closing
from pathlib import Path

import psycopg2
from psycopg2.extras import execute_values


def batches(cur, rows, version, statement, template):
    while batch := rows.fetchmany(500):
        execute_values(cur, statement, [(version,*row) for row in batch], template=template, page_size=500)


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
                CREATE TABLE IF NOT EXISTS aira.passage (
                    version text, id text, doc_id text, field text, start_char integer,
                    excerpt text NOT NULL, terms tsvector NOT NULL,
                    PRIMARY KEY(version,id), FOREIGN KEY(version,doc_id) REFERENCES aira.document);
                CREATE TABLE IF NOT EXISTS aira.lexeme (
                    version text REFERENCES aira.snapshot, word text, ndoc integer NOT NULL,
                    PRIMARY KEY(version,word));
                CREATE INDEX IF NOT EXISTS passage_terms ON aira.passage USING gin(terms);
            """)
            cur.execute("INSERT INTO aira.snapshot(version,manifest) VALUES (%s,%s)", (version,json.dumps(manifest)))
            batches(cur, src.execute("SELECT id,metadata FROM docs"), version,
                    "INSERT INTO aira.document(version,id,metadata) VALUES %s", "(%s,%s,%s)")
            # Body passages also carry their title (weight A) and authors (weight C), so a passage can match on all three.
            batches(cur, src.execute("""SELECT c.id,c.doc_id,c.field,c.start_char,c.excerpt,
                        CASE c.field WHEN 'title' THEN '' ELSE json_extract(d.metadata,'$.title') END,c.excerpt,
                        CASE c.field WHEN 'title' THEN '' ELSE coalesce(json_extract(d.metadata,'$.authors'),'') END
                        FROM chunks c JOIN docs d ON d.id=c.doc_id"""), version,
                    "INSERT INTO aira.passage(version,id,doc_id,field,start_char,excerpt,terms) VALUES %s",
                    "(%s,%s,%s,%s,%s,%s,setweight(to_tsvector('english',%s),'A')"
                    "||setweight(to_tsvector('english',%s),'B')||setweight(to_tsvector('english',%s),'C'))")
            for table, staged, column in (("document", "docs", "docs"), ("passage", "chunks", "chunks")):
                cur.execute(f"SELECT count(*) FROM aira.{table} WHERE version=%s",(version,))
                actual = cur.fetchone()[0]
                if actual != src.execute(f"SELECT count(*) FROM {staged}").fetchone()[0] or actual == 0:
                    raise ValueError("staged and destination counts differ or are empty")
                cur.execute(f"UPDATE aira.snapshot SET {column}=%s WHERE version=%s",(actual,version))
            # Document frequencies drive term weighting and spelling correction at query time.
            cur.execute("""INSERT INTO aira.lexeme SELECT %s, word, ndoc FROM ts_stat(format(
                    $q$SELECT terms FROM aira.passage WHERE version=%%L AND field<>'title'$q$, %s::text))
                WHERE length(word) <= 80""", (version, version))
            cur.execute("ANALYZE aira.passage")
    return version


if __name__ == "__main__":
    import os
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot")
    args = parser.parse_args()
    print(load(args.snapshot,os.environ["AIRA_IMPORT_DSN"]))
