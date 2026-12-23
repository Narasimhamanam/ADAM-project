## Summary

Describe what this pull request changes and why.

## Linked Issue

Closes #<!-- issue number, or N/A -->

## Type of Change

- [ ] Bug fix (`fix`)
- [ ] New feature (`feat`)
- [ ] Research benchmark / ML / explainability update
- [ ] RAG / AIRA literature pipeline update
- [ ] Documentation update (`docs`)
- [ ] Test / CI update (`test`)
- [ ] Refactor / chore (`refactor` / `chore`)

## Testing / Verification

Describe the commands you ran and their results:

- [ ] Backend tests: `cd backend && python -m pytest tests -q`
- [ ] Frontend checks: `cd frontend && npm ci && npm run lint && npm run build && node scripts/test_trajectory_frontend.cjs`
- [ ] Subject-level benchmark / rigor suite (if applicable):
  - `python -m app.research.run_subject_benchmark --output research-benchmark.json`
  - `python -m app.research.rigor`
  - `python -m app.research.repeated --seeds 30 --permutations 199 --bootstrap 1000 --trials 5`
- [ ] Health check verified (`GET /api/health` returns `status: healthy` and `database: connected`), if applicable

<!-- Include screenshots or terminal output for UI/API changes. -->

## Contributor Checklist

- [ ] My changes follow the guidelines in [CONTRIBUTING.md](../CONTRIBUTING.md).
- [ ] My PR is focused on a single logical change with clear commit messages.
- [ ] I did not commit `.env` files, API keys, secrets, or sensitive patient-identifiable data.
- [ ] For ML/trajectory changes: I verified subject-level grouping by `study_id` (zero subject leakage) and documented seeds/flags.
- [ ] For RAG/AIRA changes: citations remain grounded in verified, indexed publication summaries.
- [ ] I updated relevant documentation (`README.md`, `CHANGELOG.md`, `docs/`, or API docstrings) where needed.
