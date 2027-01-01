# Website redesign

The approved direction is **Slide glass**: glass for navigation and overlays, solid surfaces for data, and every score drawn with its uncertainty range. The work is split into phases, each shipped and tested separately.

| Phase | Scope | Status |
|---|---|---|
| 0 | Baseline measurements, clean-up, protected admin routes | Done |
| 1 | Core speed | Done |
| 2 | Design system and theme | Done |
| 3 | Layout and pages | Done |
| 4 | Motion | Done |
| 5 | Features | Done |
| 6 | Mobile and accessibility | Done |
| 7 | Backend | Done |
| 8 | Testing and final polish | Done |

The phases up to 2 kept the old pages. Phase 3 replaced them.

## Baseline

Medians of three Lighthouse 13.9.1 mobile runs on a local production build, with 300 ms added to every API reply. They are lab results from one machine, not measurements of the deployed site. Raw numbers: [performance-baseline.json](performance-baseline.json).

| Page | Performance | Accessibility | First content | Largest content | Layout shift | Download |
|---|---|---|---|---|---|---|
| Overview | 79 | 96 | 1.79 s | 1.79 s | 0.42 | 294 KB |
| Patient Explorer | 94 | 90 | 1.75 s | 3.00 s | 0.01 | 273 KB |
| Causal Audit Lab | 89 | 96 | 1.74 s | 3.63 s | 0.00 | 270 KB |
| Analyze | 99 | 89 | 1.73 s | 1.73 s | 0.02 | 266 KB |
| AIRA | 100 | 95 | 1.52 s | 1.52 s | 0.00 | 173 KB |
| Research & Validation | 99 | 95 | 1.70 s | 1.70 s | 0.00 | 228 KB |
| Rigor Suite | 92 | 95 | 1.64 s | 3.32 s | 0.00 | 229 KB |
| Reports & Evidence | 90 | 96 | 1.77 s | 3.48 s | 0.00 | 230 KB |

Every page scores 100 for best practices and 91 for SEO. Lighthouse cannot judge text over gradients, so its accessibility score misses many light-theme contrast failures. Phase 2 fixes those.

To repeat the measurement, start the API on port 8000, then from `frontend/`:

```bash
npm run build
node scripts/measure.mjs --pages overview,patients,evidence/medicines --runs 3
```

Set `CHROME_PATH` if Chrome is not installed in a standard place. `--check` compares the result with `frontend/performance-budget.json` and fails if a page is worse. CI runs it on four pages. The budget covers only accessibility, best practices, SEO and download size, because speed scores vary on shared CI machines. Tighten it when the site improves.

## Results

The same Lighthouse version, settings and delay as the baseline, on 1 January 2027. Medians where there is more than one run. Raw numbers: [performance-final.json](performance-final.json).

| Page | Performance | Accessibility | SEO | Largest content | Layout shift | Download | Runs |
|---|---|---|---|---|---|---|---|
| Overview | 99 | 100 | 100 | 1.97 s | 0.00 | 122 KB | 3 |
| Participants | 99 | 100 | 100 | 2.12 s | 0.04 | 135 KB | 3 |
| One participant's record | 98 | 100 | 63 | 2.31 s | 0.04 | 154 KB | 1 |
| Compare | 99 | 100 | 100 | 1.98 s | 0.00 | 120 KB | 1 |
| Run a model | 99 | 100 | 100 | 2.13 s | 0.00 | 127 KB | 3 |
| Reports | 99 | 100 | 100 | 2.12 s | 0.00 | 140 KB | 1 |
| Reliability | 98 | 100 | 100 | 2.13 s | 0.00 | 143 KB | 1 |
| Medicines and causes | 98 | 100 | 100 | 2.13 s | 0.00 | 134 KB | 3 |
| Published research | 99 | 100 | 100 | 1.83 s | 0.00 | 120 KB | 1 |
| Other cohorts | 99 | 100 | 100 | 1.99 s | 0.00 | 124 KB | 1 |
| Datasets | 99 | 100 | 100 | 1.99 s | 0.00 | 122 KB | 1 |
| AIRA | 99 | 100 | 100 | 2.00 s | 0.00 | 124 KB | 1 |
| Glossary | 100 | 100 | 100 | 1.85 s | 0.00 | 116 KB | 1 |
| Settings | 100 | 100 | 100 | 1.87 s | 0.01 | 117 KB | 1 |

Every page scores 100 for best practices. One participant's record scores 63 for SEO on purpose: `robots.txt` keeps single records out of search engines.

| Target | Result | Met |
|---|---|---|
| Lighthouse 95 or more in every category | 98 to 100, except SEO on a participant's record, as explained above | Yes, with that exception |
| Largest content under 2.5 s | 1.83 to 2.31 s | Yes |
| Reaction to a tap or key under 200 ms | 112 ms at most in ten flows over two runs, with the processor slowed four times (`scripts/measure_interactions.mjs`) | Yes, in the lab |
| Layout shift under 0.1 | 0.045 at most | Yes |
| 60 frames a second during page changes | Phone width: 60. At 1,440 px: 35 to 44 on average, without a graphics card and with the processor slowed four times | Phone width yes. Desktop not shown |
| No paid service | None added | Yes |

Not checked: the deployed site, which could not be reached from the development machine; real phones; Safari itself (only its engine, in WebKitGTK); screen readers; AIRA with a language-model key. After deployment, run [PageSpeed Insights](https://pagespeed.web.dev/) on the live address and compare.

## How the site loads

- **A page opened by its address** asks for its own files together with the main script. The build lists them in the HTML (`frontend/build/early-files.js`). This cut the largest content by 0.2 to 0.5 seconds on Medicines, Overview and a participant's record.
- **Pages** load when opened, and start loading when someone points at their link (`frontend/src/pages/index.js`).
- **Recorded results** (rigor, nested comparison, causal audit, published directions, datasets, integrity counts) ship with the site in `frontend/src/data/`, so they work while the server sleeps. After changing a research artifact, run `python -m app.research.export_recorded` from `backend/`. `tests/test_recorded_results.py` fails if the files differ from the API, or if they name a sample or participant.
- **Participant records** come only from the API. All reads are defined in `frontend/src/api/queries.js` and shared between pages for the visit.
- **A sleeping server** is retried for about two minutes with a message on screen. If it never answers, the page offers Try again and looks again every 15 seconds while the tab is open. Nothing is polled while the server is fine.
- **API replies** are compressed, except streamed answers, and carry a cache lifetime (`backend/app/core/delivery.py`).
- **Fonts** are served from the site. No request goes to Google.

## Pages

Four destinations: Overview, Participants, Evidence and AIRA. They are defined once, in `frontend/src/components/layout/navigation.js`.

| Group | Pages |
|---|---|
| Participants | Records, Compare, Run a model, Reports |
| Evidence | Reliability, Medicines and causes, Published research, Other cohorts, Datasets |

- **Addresses** from earlier versions still open the page that took over their content (`MOVED` in `frontend/src/App.jsx`). Any other address shows a page that says it does not exist.
- **One participant, one page.** Visits, measurements and what-if were on two pages with two chart styles. The chosen participant, visit, tab and filters are in the address, so a view can be shared.
- **Gaps stay gaps.** The model's own inputs hold 0 where nothing was recorded. The record reads health values from `history.observations[].clinical_values`, which keeps the gaps.
- **Every single score says what it is worth.** `/api/ml/predict` and `/api/ml/workflow/execute` return `fitted_with_participant`. It is true when the model was fitted on samples from that person, which applies to about three quarters of the cohort, and the page says the score is flattering.

## Design system

- **Named values** are in `frontend/src/styles/tokens.css`. Colours have roles, not hues: brand (actions, selection), case (Alzheimer's label, errors), control, and unsure (caveats, both answers possible, the guessing line). A colour always comes with a word.
- **Shared controls** are in `frontend/src/components/ui/`: Button, Field, Select, Tabs, Table, Tag, Notice and Interval.
- **Interval** draws a score with its range and the guessing line. Use it wherever a range was recorded. A range that includes guessing is hatched, and its text says so.
- **Theme** is System, Light or Dark. A short script in `index.html` applies it before the first paint. Printing always uses the light colours.
- **Contrast** is checked by `frontend/scripts/contrast.mjs`, which compares each piece of text with the pixels behind it, so gradients and glass count too.

## Motion

Every movement answers something the visitor did or something that arrived. People who ask their device for less motion get none of it.

| Movement | Why | Where |
|---|---|---|
| Pages fade for 280 ms, and the selected tab slides | Shows that the place changed, and where to | `frontend/src/hooks/useShownLocation.js`, `styles/layout.css` |
| A chosen participant's name grows into the record title | Ties the record to the row | Same |
| A range opens from its score, once, for 420 ms | The score is known only this well | `.interval-range` |
| AIRA lists its stages | They are the stages the server reports, not a timer | `pages/Assistant.jsx` |
| Copy and Download show a tick for 2 seconds | Confirms on the control that was used | `pages/Assistant.jsx`, `reports/Downloads.jsx` |

The old page stays until the next one is complete, and a thin line appears under the header if that takes longer than 0.3 seconds. Back returns to the same place on the page.

Frame times were measured in a test browser without a graphics card, with the processor slowed four times. At phone width every page change held 16.7 ms a frame (60 a second). At 1,440 px it averaged 23 to 31 ms, because that browser draws without a graphics card. Desktop smoothness on real hardware has not been measured.

## Features

- **Search** opens with Ctrl K, ⌘K or the header button, and is loaded only then (`frontend/src/components/search/`). It finds pages, participants, samples and terms. Anything else can be handed to AIRA, which waits for the visitor to send it.
- **Terms** underlined with dots open their meaning. The wording is in `frontend/src/content/glossary.js`, and `/glossary` lists all of it.
- **Shared views.** The participant, visit, tab, measure, filters and last day are in the address. Copy link is on each record.
- **Kept in the browser only:** the last five participants opened (`localStorage`, with a Clear button) and AIRA's conversations (`sessionStorage`, gone when the tab closes).

`cmdk` is the one library added. It is not part of the first download.

## Phones, keyboards and other browsers

- **Phones** have a tab bar at the bottom. While someone types to AIRA, the keyboard takes its place and the field stays above it (`hooks/useKeyboardInset.js`).
- **Targets** are at least 44 by 44 px on phones and tablets, except links and terms inside a sentence, table or list of papers.
- **Keyboard.** Nothing that gets focus ends up behind the header or the tab bar. Search is a native dialog, so focus stays in it and returns to where it was.
- **Wide screens** show the list, the history and the visit side by side.
- **High-contrast mode** draws edges and the current item as lines.

| Check | What it covers | Runs in CI |
|---|---|---|
| `check_pages.mjs` | Chromium, 18 addresses, 320 to 2,560 px: errors, overflow, target size, axe rules for WCAG 2.2 A and AA | Yes |
| `contrast.mjs` | Chromium, both themes: every piece of text against the pixels behind it | Yes |
| `test_website.mjs` | Chromium: eleven visits from start to finish, including by keyboard and on a phone | Yes |
| `check_browsers.mjs firefox` | Firefox, the same addresses and widths: errors, overflow, headings, styles | Yes |
| `check_browsers.mjs webkit` | WebKitGTK, which shares Safari's engine: the same | No, run it by hand |

Not checked: Safari itself, real phones and tablets, and screen readers. Automatic rules find only part of what a person using a screen reader would notice.

## Backend

Measured on Linux with Python 3.11, one worker, `VmRSS` of the server process:

| Moment | Before | After |
| --- | --- | --- |
| Idle, a few seconds after start | 351 MB | 151 MB |
| After opening a participant's record | not measured | 242 MB |
| After a prediction with each of XGBoost and random forest | not measured | 349 MB |

- **Modelling, plotting and language-model libraries load on first use.** The first request that needs one is slower: 0.4 to 0.9 seconds here, and more on a small server. `tests/test_lean_start.py` fails if one is imported at start-up again.
- **Model outputs are unchanged.** Twenty replies (timelines, predictions with all three models, a workflow run, causal results and a report) were equal before and after, apart from times and dates. The stored fits were rebuilt because their key covers the source files. Every stored score, model and split is equal; only recorded latencies and memory use differ.
- **AIRA keeps its PubMed connection open** and counts the topic papers once a day. It does both when the server starts, which sends PubMed the topic list and no question. This removes one request from each question, about 0.4 seconds.
- **A live search stops after 25 seconds** and says that PubMed took too long. Retries could previously outlast the website's 90-second limit, and the visitor was told that this server had not answered.
- **A participant's record is half the size before compression.** `include_visits=false` leaves out `visits`, which repeats `observations`. Without it the reply is as before.
- **Routes only handle requests.** Shared work is in `app/rag/answering.py`, `app/ml/predict_service.py` and `app/research/saved_reports.py`. A test stops other modules from importing a route.
- **`requirements.txt` is what the server needs.** `requirements-dev.txt` adds the test tools and Optuna, which only the repeated-split analysis uses.

## Checks

| Check | What it covers |
|---|---|
| `npm test` | Components, pages and the built HTML, with made-up participants |
| `scripts/test_website.mjs` | Eleven journeys through the real site and API, two of them on a phone |
| `scripts/check_pages.mjs` | 18 pages at 5 widths: errors, headings, overflow, target size, WCAG 2.2 A and AA rules |
| `scripts/contrast.mjs` | Every piece of text against the pixels behind it, in both themes |
| `scripts/check_visual.mjs` | Eight pages against the pictures in `frontend/visual/`, on a phone in light and a laptop in dark. Moving the header by 4 px fails it. A change to less than 2.5% of a picture passes, because machines draw letters differently |
| `scripts/check_browsers.mjs` | The same pages in Firefox, and in WebKit by hand |
| `scripts/measure.mjs --check` | Accessibility, best practices, SEO, layout shift and download size |

All but WebKit run in CI. Link previews use `frontend/public/share.png`, which `scripts/share_image.mjs` draws from the site.

## Access rules

These calls need the `ADMIN_TOKEN` value in an `X-Admin-Token` header. Without `ADMIN_TOKEN` on the server they always answer 403.

- `POST /api/ingest`
- `POST /api/ml/train`
- `POST /api/research/gard/status`
- `GET /api/ml/performance/comparison` with `refresh=true` or a seed other than 42
- `GET /api/ml/performance/ablation` with `seeds`

Costly public routes are limited in any 60 seconds, and answer 429 with `Retry-After` once the limit is passed:

| Group | Routes | One visitor | Everyone |
|---|---|---|---|
| Answers | AIRA questions, feedback and literature search | 30 | 120 |
| Predictions | Predictions, explanations, simulations and report downloads | 120 | 300 |
| Training | Default ablation and efficiency runs | 3 | 6 |

Counts are kept in memory by the single server process, so they reset on restart. The values are in `backend/app/core/access.py`.
