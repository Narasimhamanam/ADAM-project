# Log-ratio inputs in the nested comparison

Sequencing measures shares, not amounts: if one species rises, the shares of all the others fall. The usual answer is the centred log-ratio (CLR). The 30-repeat evaluation already tested it, but only with XGBoost. Trees do not depend on the scale of each input, so that is where the choice matters least. This adds log-ratio inputs for all three models in the nested comparison.

## Method

- The same 102 participants, splits, settings grids and selection rule (inner Brier score) as the existing nested comparison (`backend/app/research/nested_comparison.py`).
- Species in each visit are closed to one, given the fixed pseudocount of 10⁻⁶ already used by `repeated.clr`, logged and centred within the visit. Visits are then averaged per participant. Health values are unchanged.
- Nothing about the transform was chosen on outcomes. The pseudocount was fixed before this run.
- The change is measured on the same 500 resampled participant sets for both inputs, so its range is for the difference itself.

## Results

Seed 42, five outer and three inner folds. Ranges resample participants with the fitted out-of-fold scores held fixed.

| Model | AUROC | 95% range | Brier | AUPRC |
|---|---|---|---|---|
| Training prevalence | 0.478 | 0.365 to 0.595 | 0.234 | 0.361 |
| Logistic regression | 0.646 | 0.526 to 0.746 | 0.276 | 0.502 |
| Random forest | 0.773 | 0.672 to 0.863 | 0.197 | 0.613 |
| XGBoost | 0.720 | 0.608 to 0.823 | 0.212 | 0.550 |
| Logistic regression, log-ratio | 0.749 | 0.649 to 0.846 | 0.207 | 0.610 |
| Random forest, log-ratio | 0.757 | 0.652 to 0.850 | 0.197 | 0.712 |
| XGBoost, log-ratio | 0.761 | 0.659 to 0.857 | 0.187 | 0.649 |

| Change with log-ratio inputs | AUROC | 95% range | Brier | 95% range |
|---|---|---|---|---|
| Logistic regression | +0.103 | +0.012 to +0.217 | -0.069 | -0.135 to -0.018 |
| Random forest | -0.016 | -0.112 to +0.083 | -0.001 | -0.022 to +0.020 |
| XGBoost | +0.040 | -0.056 to +0.140 | -0.025 | -0.070 to +0.015 |

## Reading

- Logistic regression improves on both measures, and neither range includes zero. That is the model expected to be most affected, because it adds up inputs on their own scale.
- Random forest and XGBoost show no clear change. This agrees with the earlier 30-repeat XGBoost result (0.778 raw, 0.789 log-ratio).
- Best AUROC is still random forest on raw inputs (0.773). Log-ratio inputs did not produce a better model overall; they made the linear model competitive.

## Limits

- One split seed and 102 participants. Three models were compared without a correction for multiple comparisons.
- The ranges hold the fitted models fixed, so they leave out the variation from refitting.
- One pseudocount only. Zeros are common in species tables, and other zero handling could change the linear model's result.
- The original models reproduce to within 10⁻¹³ on this machine, not bit for bit, because numerical libraries differ between machines. Rerunning the unchanged original code gives the same differences.

Rebuild: `cd backend && python -m app.research.nested_comparison && python -m app.research.export_recorded`.
