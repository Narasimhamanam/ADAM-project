"""Read exact literature excerpts from one configured PostgreSQL snapshot."""
import os
from contextlib import closing

import psycopg2


def evidence(question, targets, restricted, result):
    result.update(index_status="unavailable", answer="The production evidence index is unavailable.",
                  explanation="A verified literature snapshot could not be opened.", sources=[],
                  caveats="Literature coverage is unavailable.")
    version = os.getenv("AIRA_INDEX_VERSION")
    dsn = os.getenv("AIRA_READ_DSN")
    if not version or not dsn:
        return result
    try:
        with closing(psycopg2.connect(dsn, connect_timeout=3, options="-c statement_timeout=4000")) as conn:
            conn.set_session(readonly=True, isolation_level="REPEATABLE READ")
            with conn.cursor() as cur:
                cur.execute("SELECT docs,chunks FROM aira.snapshot WHERE version=%s",(version,))
                coverage = cur.fetchone()
                if not coverage or not all(coverage):
                    return result
                result.update(index_status="available",index_version=version,
                              index_coverage={"documents":coverage[0],"chunks":coverage[1]},
                              answer="The available evidence does not answer this clearly.",
                              explanation="No qualifying passage was found.",
                              caveats="Retrieved passages require scientific interpretation.")
                if restricted:
                    result["explanation"] = restricted
                    return result
                missing = []
                for target in targets or [question]:
                    # Require every non-stopword in the target, including specific tracer names.
                    cur.execute("""
                        SELECT d.metadata,c.excerpt,c.id,c.start_char,c.field
                        FROM aira.chunk c JOIN aira.document d ON (c.version,c.doc_id)=(d.version,d.id)
                        CROSS JOIN plainto_tsquery('english',%s) q
                        WHERE c.version=%s AND c.field IN ('abstract','full_text') AND c.terms @@ q
                        ORDER BY ts_rank_cd(c.terms,q) DESC,c.id LIMIT 1
                    """,(target,version))
                    hit = cur.fetchone()
                    if not hit:
                        missing.append(target)
                        continue
                    meta,excerpt,chunk,offset,field = hit
                    result["sources"].append(dict(title=meta["title"],pmid=meta.get("pmid"),
                        doi=meta.get("doi"),year=meta.get("publication_date","")[:4],authors=None,
                        study_type=meta.get("study_type"),sample_size=None,claim=excerpt,
                        source_id=meta["source_id"],chunk_id=chunk,start_char=offset,field=field))
                if result["sources"]:
                    result["explanation"] = "Search matched these source passages. They have not been reviewed for entailment."
                if targets and missing:
                    result["explanation"] += " Missing evidence for: " + ", ".join(missing)
    except psycopg2.Error:
        result.update(index_status="unavailable",sources=[],answer="The production evidence index is unavailable.",
                      explanation="The literature query could not complete.",caveats="Literature coverage is unavailable.")
        for key in ("index_version","index_coverage"):
            result.pop(key,None)
    return result
