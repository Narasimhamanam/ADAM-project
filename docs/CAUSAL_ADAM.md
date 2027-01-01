# Causal-ADAM v2

Academic research only. No clinical diagnosis, treatment, individual causal effect or onset forecast.
The bundled data contain no observed control-to-AD transition.

## Run

Use Python 3.12 and `backend/requirements-dev.txt`. From backend run

```sh
python -m app.research.run_causal_audit --output causal-audit.json
python -m uvicorn app.main:app
```

From frontend run npm ci and npm run dev. Open /causal or follow the Rigor Suite link.
The API loads ten stored models from `artifacts/fitted/causal.npz`, so a small server does not train them
while a visitor waits. The file records a hash of the data and code. If either changed, the API fits again.
Rebuild it with `python -m app.research.build_fitted`. It contains no pickles and no baseline models.
The CLI replaces only a dedicated causal-audit.json. Its report includes study sample IDs.
Keep sample data within the authorized research environment.

The four endpoints under /api/research/causal are GET audit, GET sample/{sample_id},
POST counterfactual and POST explain. Example input for simulation is
`{"sample_id":"DC071","feature":"PPI","value":1}`. For explain supply just sample_id.

## Verified evidence

In a PostgreSQL database with the vector extension enabled, set AIRA_WRITE_DSN
for the indexing process only and run python -m app.rag.causal_index from backend.
Grant the AIRA_READ_DSN role schema usage and SELECT on aira.causal_verified_v1.
Use the existing GROQ_API_KEY only if remote selection is approved. No new provider.
The optional explanation sends grouped feature names, estimates, tags and verified
summaries to Groq when configured. No sample ID is sent. The dedicated path does
not use an LLM response cache. The existing baseline cache remains unchanged.

The separate pgvector table indexes the locally curated, checked authored summaries
with 2048-dimensional hashed lexical vectors. Cosine similarity above 0.10 retrieves
up to three records. PMID and summary must match the checked local corpus exactly.
Groq may select a returned PMID or abstain. Generated prose is never cited.
Without Groq, the exact summaries are returned. Without the index, sources are empty.
These sources give context, not independent validation of observed effects.

## Estimands and caveats

- Match 940 species to clade_species_df.csv. Explicitly flag the released medication
  and antibiotic fields. The other non-excluded variables are clinical or design
  covariates. A proxy flag does not establish the timing or cause of a prescription.
- For both arms use identical subject partitions, training weights, zero filling,
  subject-maximum calibration scores and finite-sample quantiles. F1 and AUROC are
  pooled out-of-fold visit metrics. Simultaneous coverage counts subjects. Singleton
  error is conditional on a one-label set. Seed 42 is one paired experiment.
- Select up to 8 taxa, 5 clinical features and 6 proxies by mean absolute out-of-fold
  TreeSHAP on earliest visits. TreeSHAP is on the margin scale, not probability.
  Local scores use held-out models. Cohort estimates and ranks include all subjects.
- Use one earliest visit per study_id, breaking ties by Sample ID. Compare presence
  versus absence for binary features and above the cohort index-visit median versus
  the remainder otherwise. These are descriptive, data-defined contrasts.
  Fit logistic ridge propensities and separate arm outcomes on other subjects,
  using age category, male, hopsn, frailty and malnutrition except the exposure.
  The adjustment set is exploratory. No verified temporal ordering or causal DAG
  is available. The cohort does not provide a distinct verified site field here.
- For arm a average m_a + I(T=a)(Y-m_a)/p_a across subjects with propensity
  clipped to [0.05,0.95]. Subtract arm zero from arm one. Report nominal 95%
  intervals using the subject score standard error, without correction for
  selection. Holm-adjusted p-values are reported separately. Sex-specific means use the same scores with at least five per arm.
  Require ten per arm overall and both outcome classes per nuisance training arm.
  E-values use R + sqrt(R(R-1)) with the larger reciprocal adjusted risk ratio R.
  They are omitted for invalid arm risks. They do not resolve reverse causation.
- Medication-Proxy denotes registry membership when estimable. For nonproxies with
  valid risks and at most 10% clipped propensities, a sign reversal or more than
  25% shrinkage is labelled Confounder-Attenuated. Otherwise Holm p below 0.05 is
  labelled Holm-Significant-Association, and a nominal interval excluding zero is
  labelled Nominal-Association. Remaining cases are inconclusive or lack support.
  These cutoffs are heuristics, not validated discovery criteria.
- v2 adds Wald p-values with Holm adjustment over the displayed contrasts. Only PPI
  use, a medication proxy, has Holm p below 0.05. No species does. v1 called five
  features "Deconfounded-Robust" from uncorrected intervals. That label is withdrawn.
- Simulation changes one feature inside the fitting-fold range. Discrete values must
  have occurred there. Other taxa are rescaled to preserve total abundance.
  Correlated medication fields are not jointly simulated. Joint support and causal
  plausibility are not guaranteed. Conformal coverage does not transfer to edits.

## Verification and paper

Run python -m pytest tests -q from backend in a Git checkout with
AIRA_EVIDENCE_MODE=regression-fixture and AIRA_TEST_DSN pointing to a disposable
PostgreSQL database with pgvector available. Never use production for tests.
Run npm run lint and npm run build in frontend. In manuscript run
python generate.py --causal-only and latexmk -pdf -interaction=nonstopmode -halt-on-error main.tex.
The optional table is independent of the existing repeated-seed results and figures.
