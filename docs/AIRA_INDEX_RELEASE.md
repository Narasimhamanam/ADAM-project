# AIRA literature index

The original ADAM paper (PMID 41036149, Methods and Table 1) reports an October 2024 collection of 76,751 publications on four topics and 2,058,502 overlapping segments. Its identifier list and executed queries are not public. AIRA therefore builds its own PubMed harvest of the same four topics and cutoff date. Counts are reported separately and must not be presented as the authors' archive.

## How AIRA answers

1. Greetings, platform questions and off-topic questions are answered without a literature search. Requests for personal medical advice are refused.
2. The question is reduced to concepts. Names for the same thing, such as "gut flora" and "gut microbiota", count as one concept. Known domain terms are spell-checked against the index.
3. PostgreSQL returns papers that contain all concepts. Concepts are dropped one at a time, to no fewer than half, only when too few papers match.
4. Each paper is represented by its best sentence. Scoring combines search position, how much of the question the sentence covers, and whether it states a result rather than an aim.
5. Up to five papers are quoted with their PMID. If nothing covers enough of the question, AIRA says so.
6. With `AIRA_LLM_SYNTHESIS=true` and a Groq key, a language model may rewrite the quotations. A sentence is removed when its citation does not exist, when a number is missing from the cited abstract, when too few of its words occur there, or when it adds a negation. These checks catch common errors, not every misreading. This mode has been tested with simulated model output only.

This is lexical search with synonyms, not embedding-based semantic search. It reads abstracts, not full text.

## Choose a source

| Setting | Use it when |
|---|---|
| `AIRA_READ_DSN` and `AIRA_INDEX_VERSION` | You can store a snapshot in PostgreSQL. Results are reproducible and questions stay on your server. The agents and literature page use it too. |
| No setting (live PubMed) | You want answers without building an index. This is the default when no snapshot is available. The question's key terms are sent to NCBI. Set `AIRA_LIVE_PUBMED=false` to turn it off. Agents never use it, because their queries can contain a participant's features. |

With live search off and no snapshot, literature questions report that the index is unavailable.

## Build the snapshot

The harvest takes about an hour without an NCBI key and can be stopped and restarted. Keep its output outside the repository. PubMed abstracts can be under publisher copyright, so do not commit or republish them.

```bash
python scripts/evidence/harvest_pubmed.py ../aira-corpus --version adam-topics-2024-10 --rights-reference "your own rights decision"
```

```bash
python scripts/evidence/stage_evidence.py ../aira-corpus/source.jsonl ../aira-corpus/manifest.json ../aira-corpus/staging.db
```

```bash
AIRA_IMPORT_DSN=postgresql://owner:password@host/database python scripts/evidence/load_postgres.py ../aira-corpus/staging.db
```

Then set `AIRA_READ_DSN` to a role with SELECT on the `aira` tables, set `AIRA_INDEX_VERSION=adam-topics-2024-10`, and restart the API. Versions are immutable: a new harvest needs a new version name. Snapshots loaded before this release used the table `aira.chunk` and must be loaded again. Keep `AIRA_EVIDENCE_MODE` unset outside tests.

## Measured retrieval

`scripts/evidence/evaluate_retrieval.py` asks questions that authors used as titles, with all titles hidden, and checks whether that paper's abstract is returned. Ranking constants were chosen on the `dev` split only. An early run on a partial index did look at 150 questions from the `test` split before that tuning, so the split was not entirely unseen. Results for the recorded corpus are in `backend/app/research/artifacts/literature_retrieval.json`:

| Method | Top 1 | Top 10 (95% CI) | Top 20 |
|---|---:|---:|---:|
| All words required (previous AIRA query) | 9.4% | 11.6% (8.8% to 14.2%) | 12.2% |
| Concepts and synonyms | 33.8% | 53.6% (49.2% to 57.8%) | 56.6% |
| Concepts, synonyms and sentence evidence (current) | 35.4% | 53.0% (48.4% to 57.2%) | 55.0% |

500 questions over 285,151 abstracts. Concept matching gives the gain in the top 10; the sentence step adds a quotation without a measurable change there.

This measures finding a known paper. It does not measure whether an answer is correct or complete.

## Build a separately labeled corpus from the authors' pubmed-stream

Dr. Huang's [pubmed-stream](https://github.com/melhzy/pubmed-stream/tree/b16ecdb78305d2ab2c5ccbdbedeb481650739f65) provides the retrieval mechanism. It is not the original October 2024 identifier list, set of four executed queries, or frozen full-text archive. A new query export can support an AIRA pilot, not an exact reproduction. Do not choose a cutoff or size just to make the count look like 76,751.

Keep acquisition separate from the API. In an isolated Python 3.12 environment, install `pubmed-stream==0.4.3`. Review data use and any excerpt-serving rights with your project first; the software's MIT license does not cover article text. Establish acquisition limits and approved topic/date queries before proceeding. For example, the following is a small **new** pilot, not one of the authors' historic queries:

```sh
QUERY='(Alzheimer Disease[MeSH Terms] OR Alzheimer*[Title/Abstract]) AND (butyrate[Title/Abstract] OR gut microbiome[Title/Abstract]) AND 2020/01/01:2024/10/31[Date - Publication]'
pubmed-stream search "$QUERY"
pubmed-stream abstracts "$QUERY" --max-results 25 --output-dir "$WORK/exports/topic-1"
python scripts/evidence/convert_pubmed_stream.py "$WORK/exports" "$WORK/converted" \\
  --version aira-pilot-YYYY-MM-DD --captured-on YYYY-MM-DD \\
  --query "$QUERY" --rights-reference 'reference to reviewed rights decision'
python scripts/evidence/stage_evidence.py "$WORK/converted/source.jsonl" "$WORK/converted/manifest.json" "$WORK/staging.db"
```

Use your actual capture date, a new immutable version, and a real rights reference. Repeat `--query` for each archived command and record result counts and failures for each partition. Keep the original files and capture logs for audit. If the rights review expressly permits indexing and serving abstracts, add `--include-abstracts`; otherwise only metadata goes in, so the answer endpoint cannot cite body passages from that snapshot. This adapter deliberately omits full text even if the upstream download included it. An approved full-text export remains a separate import path via the staging schema. Retraction flags already present in the exports are excluded, but that is not a comprehensive retraction audit.

For a full new snapshot, partition capped searches by fixed date ranges, verify each partition's target count against actual files, record any cap/truncation and file failures, and retain a deduplicated manifest. A pilot, even with successful staging and UI checks, is not full-corpus release evidence. Compare the completed corpus against those recorded queries and run held-out real-paper queries before enabling it. Never turn on the development fixture in production.

Browser CI runs the production bundle and API twice: first without any index, then against a deliberately synthetic one-document PostgreSQL snapshot. A passing test measures route/transport/rendering behavior, not historical corpus coverage or retrieval quality.
