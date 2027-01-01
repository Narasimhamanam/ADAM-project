# Contributing to ADAM-1 Enhanced (`ADAM-project`)

Thank you for your interest in contributing to **ADAM-1 Enhanced**, an open-source AI-powered Alzheimer's Disease and microbiome research platform built on the ADAM-1 research framework (University of Massachusetts, 2025).

Whether you are fixing a bug, improving explainability visualizations, strengthening benchmark rigor, or refining documentation, your contributions are welcome.

---

## Table of Contents

- [Fork, Branch, and Pull Request Workflow](#fork-branch-and-pull-request-workflow)
- [Local Development Setup](#local-development-setup)
- [Testing & Verification](#testing--verification)
- [Commit, Code Style & Review Guidelines](#commit-code-style--review-guidelines)
- [Data & Scientific Reproducibility Guidelines](#data--scientific-reproducibility-guidelines)
- [Reporting Issues & Requesting Features](#reporting-issues--requesting-features)

---

## Fork, Branch, and Pull Request Workflow

1. **Fork the repository** on GitHub (`https://github.com/Narasimhamanam/ADAM-project`).
2. **Clone your fork locally**:
   ```bash
   git clone https://github.com/<your-username>/ADAM-project.git
   cd ADAM-project
   git remote add upstream https://github.com/Narasimhamanam/ADAM-project.git
   ```
3. **Sync with `main` and create a feature branch**:
   ```bash
   git fetch upstream
   git checkout main
   git merge upstream/main
   git checkout -b feat/short-descriptive-name
   ```
   Use clear branch prefixes: `feat/`, `fix/`, `docs/`, `test/`, `refactor/`, or `chore/`.
4. **Make your changes** and verify them locally (see [Testing & Verification](#testing--verification)).
5. **Commit and push to your fork**:
   ```bash
   git add <relevant-files>
   git commit -m "feat(scope): concise summary of change"
   git push -u origin feat/short-descriptive-name
   ```
6. **Open a Pull Request** against `main` using the [Pull Request Template](.github/PULL_REQUEST_TEMPLATE.md). Link any related issue, describe your verification steps, and include screenshots for UI changes.

---

## Local Development Setup

### Option 1: Docker Compose (Recommended)

```bash
cp .env.example .env
# Edit .env and insert your GROQ_API_KEY (free tier at https://console.groq.com)

docker compose up -d
curl http://localhost:8000/api/health
```

- **Frontend:** `http://localhost:3000`
- **Backend API & Swagger Docs:** `http://localhost:8000/docs`

### Option 2: Manual Setup

**Backend (Python 3.11 / FastAPI):**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Frontend (Node.js 20 / React + Vite):**

```bash
cd frontend
npm install
npm run dev
# -> http://localhost:5173
```

*Note:* If you only need the frontend build without Puppeteer PDF rendering, set `PUPPETEER_SKIP_DOWNLOAD=true` before installing dependencies. PDF report generation requires a browser binary.

---

## Testing & Verification

Before opening a pull request, run the checks relevant to your changes:

### Backend Tests

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest tests -q
```

### Frontend Checks & Smoke Test

```bash
cd frontend
npm ci
npm run lint
npm run build
npm test
```

### Research Benchmarks & Rigor Suite

These commands run file-backed evaluations and do **not** require PostgreSQL or an LLM API key:

```bash
cd backend
python -m app.research.run_subject_benchmark --output research-benchmark.json
python -m app.research.rigor
python -m app.research.repeated --seeds 30 --permutations 199 --bootstrap 1000 --trials 5
```

### Manuscript Rebuild (if editing manuscript files)

```bash
python manuscript/generate.py
cd manuscript
latexmk -pdf -interaction=nonstopmode -halt-on-error main.tex
```

### Live Health Check

When testing against a running deployment or Docker stack, verify that `GET /api/health` returns both:
- `status: healthy`
- `database: connected`

---

## Commit, Code Style & Review Guidelines

### Commit Messages

Follow the Conventional Commits format already used across this repository:

- `feat(aira): require evidence for requested conclusions`
- `fix(ui): preserve table alignment on mobile viewports`
- `test(e2e): add multi-viewport smoke test`
- `docs: clarify local benchmark commands`
- `chore: update dependencies`

### Code Style

- **Python (`backend/`):** Target Python 3.11 (`.python-version`), keep FastAPI route handlers thin and typed, preserve API response schemas documented at `/docs`, and avoid hardcoding secrets or environment-specific URLs. Use `CORS_ORIGINS` for frontend origin configuration.
- **TypeScript / React (`frontend/`):** Pass `npm run lint` and `npm run build` with zero errors. Keep components modular and maintain responsive layouts across viewports.
- **Scope:** Keep pull requests focused on a single logical change. Do not commit `.env` files, API keys, build artifacts, or large temporary outputs.

### Review Process

1. All PRs are reviewed for correctness, test coverage, and adherence to repository research standards.
2. Changes touching ML models, evaluation scripts, conformal calibration, or trajectory logic require reproducible command outputs and confirmation of zero subject leakage.
3. Changes touching AIRA or RAG pipelines must preserve citation grounding against verified, indexed literature summaries.
4. Maintainers may request revisions before merging into `main`.

---

## Data & Scientific Reproducibility Guidelines

ADAM-1 Enhanced is a biomedical research platform. Contributions involving microbiome data, Alzheimer's Disease modeling, or literature RAG pipelines must adhere to strict scientific integrity standards:

1. **Zero Subject Leakage:** Always group and partition longitudinal observations by `study_id` (102 subjects, 335 samples). Never use naive row-level or visit-pooled splits where the same subject appears in both training and test sets.
2. **Conformal Calibration Integrity:** Keep conformal calibration scores grouped at the subject level (e.g., subject maxima) rather than visit-pooled scores when reporting coverage or abstention metrics.
3. **Empirical Trajectory vs. Future Forecasting:** Do not fabricate future disease onset dates or clinical diagnoses. The bundled cohort contains repeated measurements over observed study days (up to 311 days) with zero observed Control -> AD transitions. Keep claims strictly aligned with observed research data.
4. **Reproducible Seeds & Artifacts:** Document random seeds, number of permutations, bootstrap iterations, and exact CLI flags when updating benchmark results (for example, `--seeds 30 --permutations 199 --bootstrap 1000 --trials 5`).
5. **RAG & AIRA Evidence Grounding:** Literature answers and RAG endpoints must cite only verified, indexed publication summaries (PostgreSQL + pgvector PubMed RAG). Never fabricate PubMed IDs, DOIs, quotes, or clinical conclusions unsupported by retrieved sources.
6. **Dataset & Privacy Hygiene:** Never commit sensitive patient-identifiable information (PII), raw credentials, or restricted clinical datasets. Confirm licensing/provenance before introducing external cohorts.
7. **Research Disclaimer:** Keep UI copy, API responses, and documentation clear that this platform is a **research tool**, not a clinical diagnostic device.

---

## Reporting Issues & Requesting Features

- **Bug Reports:** Open an issue using the [Bug Report Template](.github/ISSUE_TEMPLATE/bug_report.md).
- **Feature Requests:** Open an issue using the [Feature Request Template](.github/ISSUE_TEMPLATE/feature_request.md).
- **Security / Contact:** For maintainer inquiries, contact **Narasimha Manam** at `narasimhamanam6014@gmail.com`.

Thank you for helping make microbiome and Alzheimer's research more open, explainable, and reproducible!
