/** Plain meanings, used by term help, search and the glossary page. */
export const GLOSSARY = {
  auroc: { name: 'AUROC', meaning: "The chance that a person with Alzheimer's gets a higher score than a person without. 0.5 is guessing and 1 is perfect." },
  range: { name: '95% range', meaning: 'How far a result could reasonably move if the study were repeated with other people. A wide range means the result is uncertain.' },
  brier: { name: 'Brier score', meaning: 'How far scores were from what was recorded, on average, squared. 0 is perfect. Lower is better.' },
  calibration: { name: 'Calibration', meaning: 'Whether a score means what it says. If a model is calibrated, 7 in 10 people who score 70% have the label.' },
  ece: { name: 'Average gap (ECE)', meaning: 'The average distance between the scores given and the share of people who really had the label. 0 is perfect.' },
  conformal: { name: 'Conformal prediction', meaning: 'A way to let a model answer "either" when it cannot tell, so that its answers include the right one as often as promised.' },
  leakage: { name: 'Leakage', meaning: 'When a model is tested on people it has already learned from, its score looks better than it is.' },
  shap: { name: 'SHAP', meaning: 'A way to split one score into how much each input pushed it up or down. It explains the model, not the disease.' },
  logodds: { name: 'Log odds', meaning: 'The scale a model adds up on before turning the total into a percentage. Above 0 pushes the score up, below 0 pushes it down.' },
  logratio: { name: 'Log-ratio inputs', meaning: 'Each bacterium measured against the average of all bacteria in the same sample, on a log scale. Sequencing gives shares, not amounts, so a rise in one bacterium lowers the shares of the rest; log-ratios remove that tie.' },
  shannon: { name: 'Shannon diversity', meaning: 'How many kinds of bacteria a sample has and how evenly they are spread. Higher means more varied.' },
  braycurtis: { name: 'Bray–Curtis distance', meaning: 'How different two samples are. 0 means the same bacteria in the same amounts, and 1 means nothing in common.' },
  frailty: { name: 'Clinical frailty scale', meaning: 'A rating of how frail a person is, from 1 (very fit) to 9 (terminally ill).' },
  evalue: { name: 'E-value', meaning: 'How strongly a hidden factor would have to act to explain a link away completely. Larger is sturdier.' },
  correction: { name: 'Corrected p', meaning: 'The chance of a result like this if there were no link, raised to allow for testing many inputs at once. Below 0.05 is usually called significant.' },
}
