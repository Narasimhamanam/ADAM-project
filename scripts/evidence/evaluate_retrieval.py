"""Known-item retrieval test on a loaded snapshot, using questions written by the papers' own authors.

Some papers have a question as their title. That question is asked with every title hidden from the
index, and the test is whether the paper's own abstract is returned. No answers are judged.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import random
import statistics
import sys
import threading
import time

import psycopg2

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
from app.rag import nlp  # noqa: E402
from app.rag.versioned_evidence import search  # noqa: E402

DEPTHS = (1, 5, 10, 20)


def strict(cur, version, question, *_):
    """The previous AIRA query: every word required, ranked by PostgreSQL alone."""
    cur.execute("""SELECT 'x',p.doc_id FROM aira.passage p,
        LATERAL (SELECT regexp_replace(plainto_tsquery('english',%s)::text,'''([^'']+)''','''\\1'':B','g')::tsquery q) s
        WHERE p.version=%s AND p.field<>'title' AND p.terms @@ s.q
        ORDER BY ts_rank_cd(p.terms,s.q) DESC,p.id LIMIT 20""", (question, version))
    return [doc for _, doc in cur.fetchall()]


def current(cur, version, question, total):
    return [r["meta"]["source_id"] for r in search(cur, version, question, total, body_only=True)[0]]


def relaxed(cur, version, question, total):
    """Concept and synonym matching without the sentence-level reranking."""
    return [r["meta"]["source_id"] for r in
            search(cur, version, question, total, body_only=True, rerank=False)[0]]


def evaluate(dsn, version, size=500, seed=42, workers=4, split="test"):
    with psycopg2.connect(dsn) as conn, conn.cursor() as cur:
        cur.execute("SELECT docs FROM aira.snapshot WHERE version=%s", (version,))
        total = cur.fetchone()[0]
        cur.execute("""SELECT id,metadata->>'title' FROM aira.document
            WHERE version=%s AND metadata->>'title' LIKE '%%?' ORDER BY id""", (version,))
        pool = [(i, t) for i, t in cur.fetchall() if len(nlp.concepts(t)) >= 3
                and (int(i.split(":")[1]) % 2 == 1) == (split == "test")]
    sample = random.Random(seed).sample(pool, min(size, len(pool)))
    local = threading.local()

    def ask(item):
        doc, question = item
        if not hasattr(local, "conn"):
            local.conn = psycopg2.connect(dsn)
        out = {}
        for name, method in (("strict", strict), ("relaxed", relaxed), ("aira", current)):
            start = time.perf_counter()
            with local.conn.cursor() as cur:
                found = method(cur, version, question, total)
            found = list(dict.fromkeys(found))
            out[name] = (found.index(doc) + 1 if doc in found else None, time.perf_counter() - start)
        return out

    with ThreadPoolExecutor(workers) as threads:
        rows = list(threads.map(ask, sample))
    report = dict(version=version, documents=total, eligible_questions=len(pool), questions=len(sample), seed=seed, split=split,
                  titles_hidden=True, task="return the abstract of the paper whose title is the question")
    for name in ("strict", "relaxed", "aira"):
        ranks = [r[name][0] for r in rows]
        times = sorted(r[name][1] for r in rows)
        draws, rng = [], random.Random(seed)
        for _ in range(2000):
            draws.append(statistics.fmean(bool(r and r <= 10) for r in rng.choices(ranks, k=len(ranks))))
        draws.sort()
        report[name] = dict({f"recall_at_{k}": sum(bool(r and r <= k) for r in ranks) / len(ranks) for k in DEPTHS},
                            recall_at_10_ci95=[draws[49], draws[1949]],
                            mrr_at_20=statistics.fmean(1 / r if r and r <= 20 else 0 for r in ranks),
                            median_seconds=round(times[len(times) // 2], 3),
                            p95_seconds=round(times[int(len(times) * .95)], 3))
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output")
    parser.add_argument("--size", type=int, default=500)
    parser.add_argument("--split", choices=("test", "dev"), default="test",
                        help="dev: even PMIDs, for tuning; test: odd PMIDs, for reporting")
    args = parser.parse_args()
    result = evaluate(os.environ["AIRA_READ_DSN"], os.environ["AIRA_INDEX_VERSION"], args.size, split=args.split)
    Path(args.output).write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))
