"""Versioned local pgvector index. Only serve exact verified corpus matches."""
import json
import os
from contextlib import closing

import psycopg2

from .literature_store import PUBMED_CORPUS_RAW


def verified():
    return {d["pmid"]: d for d in PUBMED_CORPUS_RAW
            if d.get("verification_status") == "METADATA_AND_SUMMARY_CHECKED"
            and d.get("content_type") == "authored_summary" and d.get("verified_on")
            and d["pmid"].isdigit()}


def vector(text):
    from sklearn.feature_extraction.text import HashingVectorizer
    return json.dumps(HashingVectorizer(n_features=2048, alternate_sign=False)
                      .transform([text]).toarray()[0].tolist())


def search(query):
    if not os.getenv("AIRA_READ_DSN"):
        return []
    corpus = verified()
    try:
        with closing(psycopg2.connect(os.environ["AIRA_READ_DSN"], connect_timeout=3,
                                       options="-c statement_timeout=4000")) as conn:
            conn.set_session(readonly=True)
            with conn.cursor() as cur:
                cur.execute("""SELECT pmid, summary, embedding <=> %s::vector AS distance
                    FROM aira.causal_verified_v1 ORDER BY distance, pmid LIMIT 3""", (vector(query),))
                return [dict(pmid=p, title=corpus[p]["title"], summary=s, url=corpus[p]["source_url"])
                        for p, s, distance in cur.fetchall() if distance < .90 and p in corpus
                        and s == corpus[p]["abstract"]]
    except psycopg2.Error:
        return []


def build(dsn):
    with closing(psycopg2.connect(dsn)) as conn, conn, conn.cursor() as cur:
        cur.execute("CREATE SCHEMA IF NOT EXISTS aira")
        cur.execute("""CREATE TABLE IF NOT EXISTS aira.causal_verified_v1
                    (pmid text PRIMARY KEY, summary text NOT NULL, embedding vector(2048) NOT NULL)""")
        for key, doc in verified().items():
            cur.execute("""INSERT INTO aira.causal_verified_v1 VALUES (%s,%s,%s::vector)
                        ON CONFLICT (pmid) DO UPDATE SET summary=excluded.summary,
                        embedding=excluded.embedding""",
                        (key, doc["abstract"], vector(doc["title"]+" "+doc["abstract"])))


if __name__ == "__main__":
    build(os.environ["AIRA_WRITE_DSN"])
