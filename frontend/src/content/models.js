import summary from '../data/summary.json'
import { number, range } from './format'

export const MODELS = [['xgboost', 'XGBoost'], ['randomforest', 'Random forest'], ['logisticregression', 'Logistic regression']]

/** What a single score is worth, in the same words wherever one is shown. */
export const exposure = fitted => fitted === true
  ? 'This model was fitted on data that already contained samples from this participant, so its score looks better than it would for a new person.'
  : fitted === false ? 'This participant was kept out of the data this model was fitted on, so the score is a fair test.'
    : 'It is not known whether this participant was in the data this model was fitted on.'

export const trust = `On people it had never seen, the full model reached an AUROC of ${number(summary.internal.auroc)} (95% range ${range(summary.internal.ci95)}). In a second cohort, a bacteria-only model did not do better than guessing.`
