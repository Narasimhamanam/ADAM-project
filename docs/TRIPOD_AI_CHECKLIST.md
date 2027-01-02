# Reporting checklists for the manuscript

Filled in on 2 January 2027 against `manuscript/main.tex` and its tables, as committed. Item wording is shortened from the official checklists:

- **TRIPOD+AI**: Collins GS et al. *BMJ* 2024;385:e078378. Table 2, read from PubMed Central PMC11019967.
- **TRIPOD-LLM**: Gallifant J et al. *Nature Medicine* 2025. Table 2, read from PubMed Central PMC12104976.

Status: **Reported**, **Partly**, **Missing**, or **Not applicable**. "Where" names the manuscript section. Numbers under "What to add" come from the bundled cohort table (`clinical_microbiome_df.csv`, 335 visits) and the project's recorded results. Check them against the source study before quoting them.

This is a first pass by an AI assistant. A co-author should check every row.

## Summary

| TRIPOD+AI | Items |
|---|---|
| Reported | 15 |
| Partly | 19 |
| Missing | 15 |
| Not applicable | 3 |
| Total, with sub-items | 52 |

The gaps group into five fixes, in order of effort:

1. **Administrative statements:** funding, conflicts of interest, protocol, registration, and patient and public involvement (18a to 18d, 19). One sentence each. "None" or "not registered" is acceptable if true.
2. **A participant table and flow** (5b, 20a, 20b, 21): dates, numbers with and without Alzheimer's, characteristics by group, and the number of people in each analysis. The values are below.
3. **Source-study details** (6a, 6b, 8a to 8c, 9c): setting, eligibility, how diagnosis and frailty were assessed and by whom. These come from Haran et al. and should be cited, not guessed.
4. **Subgroups and fairness** (3c, 14, 23a, 25): performance by sex, age band and frailty, with intervals. This needs a new analysis. With 17 men in the cohort, results for men will be very uncertain, and the paper should say so.
5. **Sample size** (10): say that the size was fixed by the existing cohort, and discuss precision.

## TRIPOD+AI

| Item | Topic | Status | Where | What to add |
|---|---|---|---|---|
| 1 | Title: study type, population, outcome | Partly | Title | Name the population (nursing-home residents) and say that it evaluates prediction models. |
| 2 | Abstract (separate checklist) | Partly | Abstract | Add the setting and the main internal result with its interval (subject AUROC 0.778, 0.680 to 0.875). |
| 3a | Healthcare context, diagnostic or prognostic, existing models | Partly | Problem and scope; Related work | State that it is a diagnostic classification task. |
| 3b | Target population, intended purpose and users | Partly | Data, ethics and code | Say who the audit is for (researchers) and that no clinical use is intended. |
| 3c | Known health inequalities | Missing | | Note differences by sex and age in dementia diagnosis, and that 17 of 102 participants are men. |
| 4 | Objectives: development, validation or both | Reported | Problem and scope | |
| 5a | Data sources, rationale, representativeness | Partly | Problem and scope; Data, ethics and code | Discuss how far nursing-home residents represent other people with Alzheimer's. |
| 5b | Dates of data collection | Missing | | Samples were collected from 12 July 2016 to 6 August 2019. |
| 6a | Setting, number and location of centres | Partly | Calibration (mentions nursing homes) | State the number and location of nursing homes, from the source study. |
| 6b | Eligibility criteria | Missing | | Summarise and cite the source study's criteria. |
| 6c | Treatments and how they were handled | Reported | Medication-proxy audit | |
| 7 | Pre-processing and quality checks | Partly | Data and protocol; Composition | Say whether checks were the same across groups. |
| 8a | Outcome definition, time horizon, how and when assessed | Partly | Problem and scope (label constant per person) | Say how and when Alzheimer's was diagnosed, from the source study, and that the task is cross-sectional. |
| 8b | Qualifications of outcome assessors | Missing | | From the source study, or say it is not reported there. |
| 8c | Blinding of outcome assessment | Missing | | Same. |
| 9a | Choice of predictors, pre-selection | Reported | Data and protocol | |
| 9b | Definition of predictors, how and when measured | Partly | Data and protocol | Add a supplementary table of the 104 non-species predictors with units and timing. |
| 9c | Qualifications of predictor assessors | Missing | | Who rated the clinical frailty scale and malnutrition score, from the source study. |
| 10 | Study size and its justification | Missing | | Say that size was fixed by the existing cohort, with no calculation, and discuss precision. |
| 11 | Missing data | Reported | Data and protocol (zero fill) | Add that 5 of 351,750 cells are missing (3 antipsychotic, 2 Parkinson's entries). |
| 12a | How data were used and partitioned | Reported | Data and protocol | |
| 12b | Handling of predictors: transforms, scaling | Reported | Data and protocol; Composition | Add the new log-ratio result for all three models (`docs/LOG_RATIO_BENCHMARK.md`). |
| 12c | Model type, building steps, tuning, internal validation | Reported | Data and protocol | |
| 12d | Heterogeneity across clusters | Partly | Calibration (exchangeability caveat) | Report whether results differ by nursing home, or say it could not be examined. |
| 12e | Performance measures and rationale | Reported | Calibration and statistical analysis | |
| 12f | Model updating after evaluation | Reported | External validation (calibration fits did not alter predictions) | |
| 12g | How predictions were calculated | Reported | Limitations and reproducibility | |
| 13 | Class imbalance methods | Partly | Data and protocol (class weighting) | Say how weighting affects calibration and that conformal sets were built on the weighted scores. |
| 14 | Approaches to fairness | Missing | | Describe the subgroup analysis, or say none was done and why. |
| 15 | Model output and thresholds | Reported | Calibration (prediction sets, prespecified levels) | |
| 16 | Differences between development and evaluation data | Reported | External validation | |
| 17 | Ethics approval and consent | Reported | Data, ethics and code | |
| 18a | Funding | Missing | | Required even if unfunded. Left out in the anonymous version; add it to the final. |
| 18b | Conflicts of interest | Missing | | Same. |
| 18c | Protocol | Missing | | "No protocol was prepared", if true. |
| 18d | Registration | Missing | | "Not registered", if true. |
| 18e | Data availability | Reported | Data, ethics and code | |
| 18f | Code availability | Partly | Limitations and reproducibility | Give the repository address in the final version. Commands are already listed. |
| 19 | Patient and public involvement | Missing | | "No patients or public were involved", if true. |
| 20a | Participant flow and numbers with and without the outcome | Partly | Abstract (102 subjects, 335 visits) | 38 with Alzheimer's and 64 without; 110 and 225 visits. Explain 490 public runs versus 335 analysed visits. A flow diagram helps. |
| 20b | Characteristics by group, missing data | Missing | | See the participant table below. |
| 20c | Predictor distributions, development versus evaluation | Partly | External validation (case fractions only) | Compare the shared genera's distributions between ADAM and AlzBiom. |
| 21 | Participants and events in each analysis | Partly | Data and protocol (proportions only) | Give counts for fitting, calibration and test in one example fold. |
| 22 | Full model specification | Partly | Data and protocol (settings) | Say where fitted models are stored (`backend/app/research/artifacts/fitted/`) and under what licence. |
| 23a | Performance with intervals, including subgroups | Partly | Results | Intervals are there. Subgroups are missing. |
| 23b | Heterogeneity across clusters | Missing | | As 12d. |
| 24 | Results of model updating | Not applicable | | No model was updated. |
| 25 | Interpretation, including fairness | Partly | Several sections | Add fairness once item 14 exists. |
| 26 | Limitations | Reported | Limitations and reproducibility | |
| 27a | Handling poor or missing inputs when used | Not applicable | | Say that the models are not intended for use, so this was not assessed. |
| 27b | User interaction and expertise needed | Not applicable | | Same. |
| 27c | Next steps, applicability and generalisability | Partly | External validation; Limitations | State the next study needed: an independent cohort for the species-plus-clinical model. |

### Participant table (item 20b)

From the bundled table, at each person's first visit. Check against the source study before use.

| | Alzheimer's | No Alzheimer's |
|---|---|---|
| People | 38 | 64 |
| Visits | 110 | 225 |
| Age, median (IQR) | 86.0 (81.0 to 93.8) | 87.5 (81.0 to 91.0) |
| Men | 6 | 11 |
| Clinical frailty scale, median | 7 | 6 |
| Follow-up in days, median (maximum) | 88 (311) | 90 (286) |

## TRIPOD-LLM

The manuscript reports no text written by a language model. AIRA's answers in the literature section are retrieved and quoted, and the new citation check (`docs/AIRA_CITATION_CHECK.md`) ran with no language model. TRIPOD-LLM therefore does not formally apply to the current paper.

It does apply if the paper reports AIRA's optional Groq summaries or the original ADAM agent workflow. This is what that would need, and what exists today:

| Item | Topic | Exists today | Still needed |
|---|---|---|---|
| 1, 2 | Title and abstract name the LLM task | | If reported, name the task: question answering over PubMed. |
| 3a, 3b, 4 | Context, intended use, objectives | Literature section | Intended users and that answers are research aids. |
| 5a to 5e | Data sources, distribution, oldest and newest text, pre-processing | Corpus of 285,151 abstracts entered by 2024-10-31; live PubMed checked on 2027-01-02 | Languages and the model's own training data, as far as the provider states. |
| 6a | Model name, version, last training date | Configured model in `backend/app/config.py` | Record the exact model and date used for each run. |
| 6b | Development, fine-tuning, alignment | Not fine-tuned | Say so. |
| 6c | Prompts and inference settings | Prompts in `backend/app/rag/literature_answer.py` | Temperature, maximum length, seed, and repeat-run consistency. |
| 6d, 6e | Raw and processed output | Summaries pass a number and wording check before use | Report how often the check rejects a summary. |
| 7a | Output quality metrics | Citation check: 143 of 143 quotes verbatim; concept coverage 0.72 | The same check on the summaries. |
| 7b, 7c | Relevance to use, how outputs were computed, date | Citation check records date and answers | Correlation with human judgments once reviewed. |
| 7d, 8a to 8c | Human assessors, instructions, agreement | Review sheet with an empty "supports" column | Two reviewers, written instructions, agreement statistic. |
| 7e | Comparison with other systems or people | Known-item retrieval compares three methods | Compare with a plain search or another assistant. |
| 9a, 9b | Prompt design process and data | | Describe how the prompts were written and tested. |
| 10, 11 | Summarisation pre-processing; instruction tuning | | State the passage selection before summarising. No tuning. |
| 12 | Compute | Answers took 0.9 s median without a model | Time and cost per answer with the model. |
| 13 to 15 | Ethics, open science, public involvement | As TRIPOD+AI 17 to 19 | As above. |
| 16a to 16d | Patient data flow | No patient data enters AIRA's literature search | Say so. |
| 17, 18 | Performance; updates | | Report against 7a and 7d. |
| 19a to 19g | Interpretation, limits, intended use, oversight, next steps | | Human oversight: every answer shows its quotes and links. |
