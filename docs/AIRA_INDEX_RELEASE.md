# AIRA evidence index release status

The original ADAM paper (PMID 41036149, Methods and Table 1) reports an October 2024 PMC collection of 76,751 publications and 2,058,502 overlapping segments. The source document list, deduplicated identities and text permissions have not been reconciled with this implementation. Our importer uses separate title, abstract and full-text fields and 1,200-character non-overlapping segments. Its counts must be reported independently.

## Stage and verify

Run on a rights-reviewed literature export. Keep source files and databases outside the repository. Import into a disposable or staging PostgreSQL database first.

1. Run `python scripts/evidence/stage_evidence.py source.jsonl manifest.json staging.db`. See the importer for required manifest fields and bibliographic schema.
2. Set `AIRA_IMPORT_DSN` in the staging job's secret environment and run `python scripts/evidence/load_postgres.py staging.db`. The transaction validates document and chunk counts and rejects an existing version. Keep each completed version immutable.
3. Grant the API database role schema usage and SELECT on the three aira tables. Set `AIRA_READ_DSN` to that role's connection string and `AIRA_INDEX_VERSION` to the selected version. Keep `AIRA_EVIDENCE_MODE` unset in staging and production.
4. Send the same literature question to the JSON and streaming endpoints. Check the final version and counts against the manifest and offline output. Test out-of-fixture papers and corroborate exact excerpts against licensed source text. A matching passage alone does not verify a scientific conclusion.
5. Roll back by selecting the previous verified version and restarting the API workers. Removing the read configuration makes literature queries report unavailable. Never enable regression-fixture mode as a production rollback.

## Remaining release evidence

PostgreSQL body-text retrieval uses lexical search. Semantic retrieval, hybrid ranking and independently reviewed entailment remain unevaluated. The production answer path presents matching excerpts conservatively and abstains from unverified conclusions. Do not use the six-paper development regression to report production recall. This PR is for staging evaluation only.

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
