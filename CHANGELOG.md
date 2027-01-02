# Changelog

## Research additions

| Finding | Resolution |
| --- | --- |
| Log-ratio inputs had been tested with XGBoost only, the model least affected by them. | Test all three models. Logistic regression gains 0.103 AUROC (0.012 to 0.217); the tree models show no clear change. |
| AIRA's citations had only been checked on a six-paper test index. | Check 143 live citations against PubMed itself. All quotes are verbatim, 14 cover less than half of the question, and support is left to a person. |
| The manuscript had not been checked against the reporting guideline journals expect. | Fill in TRIPOD+AI item by item: 15 reported, 19 partly, 15 missing, 3 not applicable. |

## Redesign phase 8: testing and final polish

| Finding | Resolution |
| --- | --- |
| A page opened by its address learned about its own files one round trip late. | List each page's files in the built HTML. |
| Search engines found no valid `robots.txt`, and could list single participants' records. | Add one that leaves pages open and keeps records out. |
| A shared link had no picture, and its description named the tools behind the site. | Add a picture and describe the site in plain words. |
| A change in one place could move another page unnoticed. | Compare eight pages with saved pictures in CI. |
| Charts, measurements and score breakdowns had no tests of their own. | Test them with made-up participants. |
| The README listed pages that no longer exist. | List the current ones. |

## Redesign phase 7: backend

| Finding | Resolution |
| --- | --- |
| The idle server used 351 MB of the free plan's 512 MB. | Load modelling and plotting libraries on first use. Idle use is now 151 MB. |
| Every AIRA question opened a new connection and counted PubMed's topic papers again. | Keep the connection, count once a day, and do both at start-up. |
| A slow PubMed could outlast the website's time limit and was reported as this server failing. | Stop after 25 seconds and name PubMed. |
| A participant's record sent each visit twice. | Let the website leave the second copy out. |
| Agents and reports imported route files. | Move shared logic out of the routes. |
| The server installed the test tools. | Move them to `requirements-dev.txt`. |

## Redesign phase 6: mobile and accessibility

| Finding | Resolution |
| --- | --- |
| On phones, the tab bar hid links and buttons reached with a keyboard. | Keep focused items clear of the header and the tab bar, and test every tab stop. |
| The tab bar stayed above the on-screen keyboard while typing to AIRA. | Hide it while typing, and keep the field above the keyboard. |
| In Safari's engine, Run a model scrolled sideways at 320 px. | Cut off long choices inside their field. |
| The theme buttons and AIRA's options were less than 44 px high. | Make them 44 px. |
| High-contrast mode lost edges and the current item. | Draw them as lines. |
| Only Chromium was checked. | Check every page in Firefox in CI, and in WebKit by hand. |

## Redesign phase 5: features

| Finding | Resolution |
| --- | --- |
| Finding a participant meant going to one page first. | Search for a page, participant, sample or term from anywhere. |
| Terms such as AUROC and conformal were not explained where they are used. | Open the meaning in place, and list all of them on one page. |
| A reload lost the conversation with AIRA. | Keep it until the tab closes. |
| The measure drawn and the chosen sample on the Medicines page were not in the address. | Put them there, and add Copy link to each record. |

## Redesign phase 4: motion

| Finding | Resolution |
| --- | --- |
| Opening a page showed a blank area while it loaded. | Keep the old page until the next one is complete, then fade. |
| Back returned to the top of the page. Opening a record on a phone could start halfway down. | Remember the place on each page, and start new ones at the top. |
| AIRA showed one line that replaced itself. | List the stages the server reports. |
| Copy and Download confirmed away from the button, or not at all. | Confirm on the button and announce it. |

## Redesign phase 3: layout and pages

| Finding | Resolution |
| --- | --- |
| Eight sidebar items overlapped in purpose, and Causal Lab and the longitudinal page were missing from it. | Four destinations with pages inside them. Old addresses still work. |
| A participant was spread over two pages with two chart styles. | One record with visits, measurements and what-if. |
| The record showed 0 for health values that were never recorded. | Read the values that keep gaps, and say "Not recorded". |
| Single scores came from a model that had usually been fitted on the same participant, and nothing said so. | The API returns `fitted_with_participant`, and every score states it. |
| Six different AUROC values appeared without an explanation. | One table on the Reliability page says what each measured and which to use. |
| An unknown address opened Overview without a word. | A page says the address does not exist. |
| Run a model played timed progress stages that did not match any work. | It shows what was asked and waits for the reply. |
| Medicine results called a shrinking link "attenuated" and mixed kinds with verdicts. | State whether each link survives correction. |
| The browser checks used two tools and covered seven pages. | One tool. Every page is opened at five widths and checked for errors, overflow, accessibility rules and contrast. |

## Redesign phase 2: design system and theme

| Finding | Resolution |
| --- | --- |
| Two sets of colour values and six accent colours competed. | Use one set, with a role for each colour. |
| Light mode had text as faint as 1.6 to 1. | Point every old colour name at the new values and check rendered pages in both themes. |
| The page started dark, then turned light, and ignored the system setting. | Choose the theme before the first paint. Offer System, Light and Dark. |
| Text went down to 9 px. | Use 13 px as the smallest size. |
| Ranges were small grey text beside the score. | Add a chart that draws the score, its range and the guessing line. |
| The site icon was the logo of the build tool. | Use the ADAM-1 mark. |

## Redesign phase 1: core speed

| Finding | Resolution |
| --- | --- |
| Every page loaded all ten pages, and fonts came from Google before the first paint. | Load each page on its own. Serve one variable font from the site. |
| Overview shifted by 0.42 while loading. | Show recorded results with the page, so nothing is filled in later. |
| Recorded results needed the API, so a sleeping server made the site look broken. | Ship cohort-level results with the site. Keep participant records on the API. |
| The browser gave up before a sleeping server could wake, and never tried again. | Retry for about two minutes, say what is happening, and repeat failed requests when the server answers. |
| API replies were not compressed or cacheable. | Compress them, except streamed answers, and set a cache lifetime. |
| Other hosts could not read the report file name or the wait time after a limit. | Expose both headers. |
| Every open tab checked the server and database every 30 seconds. | Check only after a failure. |
| 22 KB of demo phase definitions shipped to every visitor and did nothing. | Remove them. |
| `axios`, `follow-redirects` and React Router had security notices. | Replace axios with a small fetch wrapper and move to React Router 7. `npm audit --omit=dev` reports none. |

## Redesign phase 0: baseline and clean-up

| Finding | Resolution |
| --- | --- |
| Anyone could start ingestion or model training, or change the GARD request status. A new `seed` on the comparison route also trained models and wrote files. | Require an `X-Admin-Token` header that matches `ADMIN_TOKEN`. Limit how often AIRA, predictions and default training runs can be called. |
| An unknown sample showed "Could not load this record" because the API client discarded the response status. | Keep the status, and show "Record not found." |
| The site icon pointed to a missing file. | Use the existing `favicon.svg`. |
| 46 files in `frontend/src` were never used by the app. | Delete them, with the one test and the API client functions that only served them. |
| Speed was not measured anywhere. | Add `frontend/scripts/measure.mjs`, a recorded baseline and a CI budget. See `docs/REDESIGN.md`. |

## Live site fixes

| Finding | Resolution |
| --- | --- |
| AIRA reported an unavailable index on servers without `AIRA_LIVE_PUBMED`. | Live PubMed search is now the default when no index is configured. Set it to `false` to turn it off. A PubMed outage has its own message. |
| The Causal Audit Lab, participant profile and performance page trained models during the request, which took minutes on a small server. | Ship stored fits that are checked against a hash of the data and code. |
| Timeline scores came from a model trained on about 75% of the same participants. | Score each visit with a model that never saw the participant. |
| Model work in trajectory and research endpoints blocked every other request. | Run those endpoints in worker threads. |
| Questions naming an author returned papers by other people. | Search only that author's papers. |
| "What is AD?" returned loosely related findings. | Prefer sentences that define the term. |
| Observed Biomarkers showed no biomarkers, and the Research Twin Lab used only fictional data. | Show every recorded measurement by visit, charts over time, and a simulation on the participant's own visits. |
| Selected tabs were unreadable in light mode, search icons covered text, and the AIRA sphere had a bright square behind it. | Correct the styles and shader. |

## Literature search and concordance

| Finding | Resolution |
| --- | --- |
| AIRA's production path had no literature index, and its agents and literature page searched six bundled summaries. | Add a PubMed harvester, a PostgreSQL index of 285,151 abstracts and an optional live PubMed mode. |
| The query required every word of a question, so most natural questions returned nothing. | Analyse questions into concepts with synonyms and spelling correction, and rank by the best sentence. |
| Greetings, platform questions and benchmark questions reported an unavailable index in production. | Answer them before searching. |
| Questions about ADAM10 were answered with the platform description. | Match platform phrases on whole words. |
| Feedback on any paper outside the six bundled summaries was rejected. | Accept any valid PubMed identifier. |
| Passages were cut every 1,200 characters, often inside a sentence. | Split only between sentences. |
| The record line in AIRA answers showed broken characters. | Use a valid separator. |
| The explanations never tested whether published findings agree with this cohort. | Add a genus-level concordance analysis to the Causal Audit Lab and manuscript. |

## Publication audit

| Finding | Resolution |
| --- | --- |
| The legacy report page (no longer routed), its PDF sample and an AIRA fallback cited PMC identifiers that were never verified. PMC8112940 is an unrelated article on titanium implants. | Show only records from the verified PubMed index. |
| The AIRA agent API and the legacy Markdown export gave every sample a low-risk verdict, and the export reused one sample's SHAP values. | Build every statement from the sample's own prediction and attributions. |
| In the same code, missing predictions appeared as 6.0%, 21.2% or 9.8%, and missing covariates as plausible values. | Show missing values as unavailable. |
| MRI, PET and cognitive classifiers showed accuracies credited to OASIS and ADNI publications without a verifiable source. | Remove the numbers and mark the models as not evaluated. |
| The causal audit labelled features "Deconfounded-Robust" without multiplicity correction. | Add Holm-adjusted p-values and neutral labels. No species remains significant. |
| The README listed CNN, Grad-CAM, LIME and Integrated Gradients features that do not exist. | Remove them. |
| Recorded model benchmarks were described as 30 seeds per model. | State 10 runs per model. |
| The causal page broke the sidebar check used in CI. | Update the expected navigation. |

## Repository audit and subject-level research benchmark

| Finding | Resolution |
| --- | --- |
| Database startup caught optional extension errors inside a transaction already marked failed. | Use independent savepoints so schema setup can continue. Track startup tasks, cancel them on shutdown, and dispose of the database pool. Performance prewarming is opt-in. |
| Implicit CORS trusted arbitrary Render tenants and the deployment template allowed all origins. | Use explicit allowed origins in the app and Render configuration. |
| Dataset cache initialization was unsynchronized, and split validation could omit missing subject IDs or accept ambiguous labels. | Synchronize default loads and check sample uniqueness, labels, grouping fields, and supported protocols. |
| Prediction caches matched feature counts and experimental training could overwrite the inference artifact. | Share baseline model lookup, fingerprint training matrices, ordered names, seed and parameters, and write artifacts atomically. Train custom API requests without persisting over baseline artifacts. |
| Model and protocol input was loosely constrained before use in filesystem names. | Normalize approved model names, validate protocols, and reject out-of-range split fractions and non-finite custom inputs. |
| Some benchmarks reused a fixed seed's model or derived reference diversity from held-out controls. | Match workflow inference and reference diversity to each benchmark's training subjects. Apply the same rule to the legacy ablation and identify its deterministic consensus proxy. |
| Medication and comorbidity fields were counted as taxa and unrelated dataframes could share a control centroid. | Match columns against the actual 940-species taxonomy and compute each centroid from the supplied reference. |
| Missing labels or single-class outcomes could appear as normal results, and undersized bootstraps received fabricated intervals. | Reject missing prediction ground truth, omit undefined ROC metrics and intervals, and keep binary confusion matrices two-dimensional. |
| The digital twin used known diagnosis, random Shannon values, and fixed uncertainty estimates. | Use subject-held-out XGBoost scores and measured diversity. Return unavailable calibration and interval fields explicitly. |
| External taxonomy audits, imaging observations and portions of the literature index had unsupported values or provenance. | Use the measured local taxonomy, report unavailable external manifests and imaging, and index verified publication summaries. |
| LLM cache keys ignored evidence and writes were neither atomic nor bounded. | Include model inputs and retrieved content in cache keys, isolate historical data, and bound and synchronize runtime cache writes. |
| The research UI read the wrong modality field, and the duplicate reports key disabled linting once ESLint was configured. | Match the API response, retain one reports route definition, add ESLint configuration, and update tests for the consolidated routing. |
| The frontend image build attempted to download a browser during dependency installation. | Skip Puppeteer's optional browser download during Docker and Render builds. |
| The data tests depended on a Windows-only path and silently skipped assertions when it was absent. | Validate the committed cohort files on all platforms, including sample overlap and the full Bray–Curtis matrix. |

The audited baseline is `1f2244b5358df9235d514a9960d444cb314f3535`. The audit inspected the full repository tree and 54 commit summaries, retrieved and verified 301 text blobs, and used the published paper and original XGBoost notebook as methodological references. Nine existing binary assets were inventoried. External cohort ingestion and live model-provider validation require separately available research data and credentials.
