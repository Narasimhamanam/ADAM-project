# Digital twin scenario lab

The prototype is deliberately a **synthetic research sandbox**, not a personalized twin,
medical alert, or model of disease or treatment. It has no participant inputs, uses no
clinical endpoint, stores nothing, makes no network requests, and never feeds scenarios
back into the observed-history view. The arbitrary units must not be mapped to any clinical
score. The participant explorer is a separate observational work surface.

## What the demonstration validates

- Vary the illustrative follow-up window and collection cadence. Display observed availability
  as recorded/scheduled; an empty schedule is not 0% coverage.
- Missing observations remain missing; the scenario never imputes or extrapolates them.
- The final recorded measurement is compared to the fictional day-180 anchor only when its
  measurement method matches. Complete follow-up does not rescue incomparable methods.
- Changes are descriptive, not a treatment effect, diagnostic result, or patient warning.

`cd frontend && npm test -- src/components/researchTwinScenario.test.js`
exercises all allowed settings, deterministic results, and the comparability and missingness gates.

## Gates for a future prediction study

1. Lock the cohort, eligibility, index visit, target transition, forecast horizons, follow-up,
   censoring and competing risks before training. Audit event counts, loss to follow-up,
   measurement changes, missing modalities and repeated visits. If no usable transition events
   exist, keep the system observational.
2. Use participant-level, time-aware development folds and an independent validation cohort.
   Compare a simple landmark baseline to any dynamic model; report discrimination, calibration,
   uncertainty, and performance by follow-up completeness. Avoid carrying measurements through
   gaps without a prespecified analysis.
3. Evaluate any proposed clinician-facing alert in silent mode first: threshold provenance,
   lead time, false alerts, missed events, subgroup reliability, and consequences of escalation.
   Thresholds must be independently chosen and clinically reviewed, not inferred from the toy data.
   Prospective workflow evaluation, appropriate permissions and clinical oversight are needed
   before any patient-facing feature. Untested what-if changes are not causal estimates.

## What it would take to support an actual warning

1. Define the clinical action before training. A research question could be
   whether a 12-month review threshold helps clinicians identify people who
   need an additional assessment. A diagnostic label or classifier score
   alone must not trigger a notification.
2. Obtain authorized, longitudinal records with dated and adjudicated
   outcomes, enough real transitions, follow-up duration, and documented
   measurement methods. Freeze the index visit, predictors available as of
   that visit, eligibility, outcome window, censoring, and competing events.
   Measure sample size for the intended precision, not just total visit count.
3. Compare a simple baseline to a prespecified time-to-event model. Split by
   person and time; use an external cohort. Publish horizon-specific
   calibration, discrimination and Brier score, uncertainty, and performance
   when data is missing or collected differently. No random row splits,
   synthetic outcome labels, or reuse of the test set for threshold tuning.
4. Evaluate thresholds in a silent prospective study. Measure false alerts,
   missed cases, alert burden, time to review, and performance across sites
   and subgroups. Have clinical and ethics reviewers assess explanations,
   escalation, user consent, and the intended jurisdiction before exposing
   individual warnings. The app must not infer that a diet, supplement, or
   treatment caused an observed change without evidence designed for that
   causal question.

Until these gates are met, useful review flags are about the **data**:
missing measurements, changes in measurement method, and lack of follow-up.
They do not establish disease progression or instruct someone to change care.
