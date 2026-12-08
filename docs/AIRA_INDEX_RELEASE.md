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
