"""Search one immutable PostgreSQL literature snapshot, or PubMed itself, and answer with citations."""
import difflib
import os
import re
import time
from contextlib import closing
from functools import lru_cache
from itertools import combinations
from math import ceil

import httpx
import psycopg2

from app.core.logging import get_logger
from app.rag import literature_answer, nlp, pubmed

logger = get_logger(__name__)
CANDIDATES, ENOUGH = 150, 8
# Well inside the 90 seconds the website waits, so a visitor is told what happened.
LIVE_SECONDS = 25
SCOPE = " OR ".join(pubmed.TOPICS.values())
# Author names are stored with weight C, so a name never matches ordinary words.
AUTHOR_MATCH = r"regexp_replace(phraseto_tsquery('english',%s)::text, '''([^'']+)''', '''\1'':C', 'g')::tsquery"
# Words that tend to appear where a paper says what something is.
DEFINING = "'progress | character | defin | group | process | caus'::tsquery"
NO_MATCH = "No indexed passage covers enough of the question. Try naming the condition, organism, drug or biomarker."


def _tsquery(groups, needed, body_only=False):
    """SQL for 'at least `needed` of these concepts', with parameters."""
    parts, params = [], []
    for group in groups:
        part = " || ".join(["phraseto_tsquery('english',%s)"] * len(group))
        if body_only:
            part = f"regexp_replace(({part})::text, '''([^'']+)''', '''\\1'':B', 'g')::tsquery"
        parts.append(f"({part})")
        params.append(group)
    combos = list(combinations(range(len(groups)), needed))
    sql = " || ".join("(" + " && ".join(parts[i] for i in combo) + ")" for combo in combos)
    return sql, [v for combo in combos for i in combo for v in params[i]]


def _analyse(cur, version, question, total):
    """Concepts with corpus weights. Words absent from the corpus are corrected when one close match exists."""
    def frequency(group):
        cur.execute("""SELECT coalesce(sum(least_docs),0) FROM (
                SELECT min(coalesce(l.ndoc,0)) least_docs FROM unnest(%s::text[]) v(name)
                CROSS JOIN LATERAL unnest(to_tsvector('english',v.name)) t
                LEFT JOIN aira.lexeme l ON l.version=%s AND l.word=t.lexeme GROUP BY v.name) s""", (group, version))
        return int(cur.fetchone()[0])

    def named(word):
        # A capitalised word inside the question is probably a person or organism, so it is left alone.
        return word[:1].isupper() and not question.strip().startswith(word)

    groups, notes, weights = nlp.concepts(question), [], []
    for index, group in enumerate(groups):
        count = frequency(group)
        # Misspellings also occur in a few abstracts, so "rare" is checked as well as "absent".
        known = nlp.known_spelling(group[0]) if count < 20 and len(group) == 1 and len(group[0]) >= 5 and not named(group[0]) else None
        if known:
            notes.append(f"{group[0]} → {known[0]}")
            groups[index], count = known, frequency(known)
        elif not count and not named(group[0]) and len(group) == 1 and len(group[0]) >= 5 and group[0].isalpha():
            word = group[0].lower()
            cur.execute("""SELECT word,ndoc FROM aira.lexeme WHERE version=%s AND word LIKE %s
                           AND length(word) BETWEEN %s AND %s AND ndoc >= 20""",
                        (version, word[:1] + "%", len(word) - 3, len(word) + 2))
            known = dict(cur.fetchall())
            close = difflib.get_close_matches(nlp.stem(word), known, n=3, cutoff=0.8)
            if close:
                fixed = max(close, key=lambda w: (round(difflib.SequenceMatcher(None, nlp.stem(word), w).ratio(), 1),
                                                  known[w]))
                notes.append(f"{group[0]} → {fixed}")
                groups[index], count = [fixed], known[fixed]
        weights.append(nlp.idf(count, total))
    return groups, weights, notes


def search(cur, version, question, total, body_only=False, limit=CANDIDATES, rerank=True, minimum=None):
    """Ranked (rows, groups, notes, complete matches). Relaxes the query only when strict matching finds little."""
    author, text = nlp.split_author(question)
    kind = nlp.question_type(question)
    groups, weights, notes = _analyse(cur, version, text, total)
    unique = {}
    for group, weight in zip(groups, weights):
        unique.setdefault(group[0].lower(), (group, weight))
    # Long questions keep their most specific concepts; this also bounds the SQL combinations.
    order = sorted(unique.values(), key=lambda p: -p[1])[:7]
    if not order and not author:
        return [], [], notes, 0
    groups, weights = [p[0] for p in order], [p[1] for p in order]
    extra, extra_params = "", []
    if author:
        extra = " && " + AUTHOR_MATCH
        extra_params = [author]
    elif kind == "definition" and len(groups) == 1 and not body_only:
        extra = f" && {DEFINING}"
    passages, complete = {}, 0
    for needed in range(len(groups), min(len(groups), minimum or max(1, ceil(len(groups) / 2))) - 1, -1):
        expression, params = _tsquery(groups, needed, body_only)
        if extra:
            expression, params = (f"({expression}){extra}" if groups else extra[4:]), [*params, *extra_params]
        cur.execute(f"""WITH q AS MATERIALIZED (SELECT {expression} AS q),
            hits AS MATERIALIZED (
                SELECT p.id, p.doc_id, ts_rank_cd('{{0.1,0.2,0.6,1.0}}', p.terms, q.q, 1) AS rank
                FROM aira.passage p, q WHERE p.version=%s AND p.field<>'title' AND p.terms @@ q.q)
            SELECT p.id,p.field,p.start_char,p.excerpt,d.metadata,(SELECT count(DISTINCT doc_id) FROM hits)
            FROM (SELECT * FROM hits ORDER BY rank DESC,id LIMIT %s) h
            JOIN aira.passage p ON p.version=%s AND p.id=h.id
            JOIN aira.document d ON d.version=p.version AND d.id=p.doc_id ORDER BY h.rank DESC,h.id""",
                    (*params, version, limit, version))
        rows = cur.fetchall()
        if needed == len(groups):
            complete = rows[0][5] if rows else 0
        for pid, field, start, excerpt, meta, _ in rows:
            passages.setdefault(pid, dict(id=pid, field=field, start_char=start, excerpt=excerpt,
                                          meta=dict(meta, title="", authors="") if body_only else meta))
        if len(passages) >= ENOUGH:
            break
    if not rerank:
        return list(passages.values()), groups, notes, complete
    ranked = literature_answer.rank(passages.values(), groups, weights, kind, bool(author))
    return ranked, [[author]] * bool(author) + groups, notes, complete


def _finish(question, targets, find, result):
    """Shared answer assembly for snapshot and live search."""
    notes = []
    if targets:
        rows, missing = [], []
        for target in targets:
            hits, _, found, _ = find(target)
            notes += found
            fresh = next((h for h in hits if all(h["id"] != r["id"] for r in rows)), hits[0] if hits else None)
            if fresh:
                rows.append(dict(fresh, target=target))
            else:
                missing.append(target)
        if rows:
            result["sources"] = [literature_answer.source(r) for r in rows]
            result.update(answer=" ".join(f"{r['target']}: {r['claim']} [{i}]" for i, r in enumerate(rows, 1)),
                          answer_mode="quotations",
                          explanation="Separate quotations for each item, not a head-to-head comparison.")
        if missing:
            result["explanation"] += " Missing evidence for: " + ", ".join(missing)
    else:
        rows, groups, notes, complete = find(question)
        result["concepts"] = [g[0] for g in groups]
        if nlp.question_type(question) != "definition" or len(groups) != 1:  # Definition searches are narrowed.
            result["matching_documents"] = complete
        if rows:
            literature_answer.compose(question, rows, result)
            if nlp.question_type(question) == "count":
                result["answer"] = (f"{complete:,} papers in this index mention "
                                    f"{' and '.join(g[0] for g in groups)}. Examples: " + result["answer"])
    if notes:
        result["correction_notice"] = "I read this as: " + "; ".join(dict.fromkeys(notes))
    return result


@lru_cache(maxsize=1)
def topic_total(day):
    """How many abstracts PubMed holds on the ADAM topics. Asked once a day, or again after a failure."""
    return pubmed.search(pubmed.shared_client(), f"({SCOPE}) AND hasabstract",
                         deadline=time.monotonic() + LIVE_SECONDS, retmax=0)[0]


def _today():
    return time.strftime("%Y-%m-%d", time.gmtime())


def live_search_on():
    return os.getenv("AIRA_LIVE_PUBMED", "true").lower() != "false"


def warm():
    """Open the PubMed connection and count the topics, so the first question does not wait for either."""
    if not live_search_on() or os.getenv("AIRA_INDEX_VERSION") or os.getenv("AIRA_EVIDENCE_MODE") == "regression-fixture":
        return
    try:
        topic_total(_today())
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("aira_warm_up_failed", error=type(exc).__name__)


def _live(question, targets, result):
    """Ask PubMed directly, within the ADAM topics. The question text leaves this server."""
    client, deadline = pubmed.shared_client(), time.monotonic() + LIVE_SECONDS

    def find(text):
        author, topic = nlp.split_author(text)
        groups = nlp.concepts(topic)[:7]
        if not groups and not author:
            return [], [], [], 0
        found = lookup(text, groups, author)
        if not found[3]:
            # Only an empty result suggests a misspelling; retry once with known domain words.
            fixes = {i: nlp.known_spelling(g[0]) for i, g in enumerate(groups) if len(g) == 1 and len(g[0]) >= 5}
            fixes = {i: g for i, g in fixes.items() if g}
            if fixes:
                notes = [f"{groups[i][0]} → {g[0]}" for i, g in fixes.items()]
                retry = lookup(text, [fixes.get(i, g) for i, g in enumerate(groups)], author)
                return retry[0], retry[1], notes, retry[3]
        return found

    def lookup(text, groups, author):
        kind, fixed = nlp.question_type(text), f"({SCOPE}) AND hasabstract"
        if author:
            name = re.sub(r"[^\w -]", "", author)
            fixed += f" AND {name}[au]"
        elif kind == "definition" and len(groups) == 1:
            fixed += " AND review[pt]"
        weights = [1.0] * len(groups)
        # Only letters, digits, spaces and hyphens reach PubMed, so a question cannot add search operators.
        clean = [[re.sub(r"[^\w -]", "", v) for v in g] for g in groups]
        clauses = ["(" + " OR ".join([f'"{v}"[tiab]' for v in g]
                                     + [f'{g[0]}[au]'] * (len(g) == 1 and g[0][:1].isupper())) + ")" for g in clean]
        count, ids = pubmed.search(client, " AND ".join([fixed, *clauses]), deadline=deadline,
                                   retmax=40, sort="relevance")
        if len(ids) < ENOUGH and len(clauses) > (1 if author else 2):
            loose = " OR ".join("(" + " AND ".join(c) + ")" for c in combinations(clauses, len(clauses) - 1))
            ids += [i for i in pubmed.search(client, f"{fixed} AND ({loose})", deadline=deadline,
                                             retmax=40, sort="relevance")[1] if i not in ids]
        rows = pubmed.fetch(client, ids, deadline=deadline) if ids else []
        passages = [dict(id=r["source_id"], field="abstract", start_char=0, excerpt=r["abstract"],
                         meta={k: v for k, v in r.items() if k != "abstract"}) for r in rows if r.get("abstract")]
        return (literature_answer.rank(passages, groups, weights, kind, bool(author)),
                [[author]] * bool(author) + groups, [], count)

    total = topic_total(_today())
    result.update(index_status="available", index_version="pubmed-live",
                  index_coverage={"documents": total, "chunks": total})
    return _finish(question, targets, find, result)


def documents(query, top_k):
    """Papers for the agents and search page, or None when no snapshot is configured or readable.

    Agent queries can contain a participant's features, so this never falls back to live PubMed.
    """
    version, dsn = os.getenv("AIRA_INDEX_VERSION"), os.getenv("AIRA_READ_DSN")
    if not version or not dsn:
        return None
    try:
        with closing(psycopg2.connect(dsn, connect_timeout=3, options="-c statement_timeout=8000")) as conn:
            conn.set_session(readonly=True)
            with conn.cursor() as cur:
                cur.execute("SELECT docs FROM aira.snapshot WHERE version=%s", (version,))
                total = cur.fetchone()
                if not total or not total[0]:
                    return None
                rows, groups, _, _ = search(cur, version, query, total[0], rerank=False, minimum=1)
    except psycopg2.Error as exc:
        logger.warning("aira_snapshot_failed", error=type(exc).__name__)
        return None
    out = {}
    for row in rows:
        meta, text = row["meta"], row["excerpt"]
        if not meta.get("pmid") or meta["pmid"] in out:
            continue
        hits = nlp.matched(groups, meta["title"] + " " + text)
        out[meta["pmid"]] = dict(
            pmid=meta["pmid"], title=meta["title"], authors=meta.get("authors", ""), journal=meta.get("journal", ""),
            year=int(meta.get("publication_date", "0")[:4] or 0), abstract=text, content=text, keywords="", key_taxa=[],
            snippet=text[:250] + ("..." if len(text) > 250 else ""), source_url=meta["provenance"],
            similarity_score=round(sum(hits) / len(hits), 4))
        if len(out) == top_k:
            break
    return list(out.values())


def evidence(question, targets, restricted, result):
    unavailable = dict(index_status="unavailable", answer="The production evidence index is unavailable.",
                       explanation="A verified literature snapshot could not be opened.", sources=[],
                       caveats="Literature coverage is unavailable.")
    ready = dict(answer="The available evidence does not answer this clearly.", explanation=NO_MATCH, sources=[],
                 caveats=restricted or "Abstracts can omit limitations. Conflicting studies may exist beyond those quoted.")
    version, dsn = os.getenv("AIRA_INDEX_VERSION"), os.getenv("AIRA_READ_DSN")
    original = dict(result)
    if version and dsn:
        try:
            with closing(psycopg2.connect(dsn, connect_timeout=3, options="-c statement_timeout=8000")) as conn:
                conn.set_session(readonly=True, isolation_level="REPEATABLE READ")
                with conn.cursor() as cur:
                    cur.execute("SELECT docs,chunks FROM aira.snapshot WHERE version=%s", (version,))
                    coverage = cur.fetchone()
                    if coverage and all(coverage):
                        result.update(ready, index_status="available", index_version=version,
                                      index_coverage={"documents": coverage[0], "chunks": coverage[1]})
                        return _finish(question, targets,
                                       lambda text: search(cur, version, text, coverage[0]), result)
        except psycopg2.Error as exc:
            logger.warning("aira_snapshot_failed", error=type(exc).__name__)
    if live_search_on():
        try:
            result.clear()
            result.update(original, **ready)
            return _live(question, targets, result)
        except httpx.TimeoutException:
            logger.warning("aira_live_search_slow", seconds=LIVE_SECONDS)
            unavailable.update(answer="PubMed took too long to answer.",
                               explanation=f"The search stopped after {LIVE_SECONDS} seconds without a full reply. "
                                           "Nothing was filled in. Please try again in a minute.")
        except (httpx.HTTPError, ValueError, pubmed.ET.ParseError) as exc:
            logger.warning("aira_live_search_failed", error=type(exc).__name__)
            unavailable.update(answer="PubMed did not respond.",
                               explanation="The literature search could not be completed. Please try again in a minute.")
    result.clear()
    result.update(original, **unavailable)
    return result
