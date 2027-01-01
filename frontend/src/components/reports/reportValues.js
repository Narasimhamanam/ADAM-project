/** Presentation of a model score. Missing scores stay missing; nothing is substituted. */
export function describeRisk(prediction) {
  const value = prediction?.alzheimers_risk_probability
  const available = typeof value === 'number' && Number.isFinite(value)
  if (!available) return { available, percent: 'Unavailable', isHigh: false, label: 'PREDICTION UNAVAILABLE' }
  const isHigh = value >= 0.5
  return {
    available,
    percent: `${(value * 100).toFixed(1)}%`,
    isHigh,
    label: isHigh ? 'ELEVATED MODEL-PREDICTED RISK' : 'LOW MODEL-PREDICTED RISK',
  }
}

/** Largest attributions in one direction, formatted for prose. */
export function topContributions(prediction, direction, limit = 3) {
  return (prediction?.feature_contributions || [])
    .filter((c) => (direction === 'increasing' ? c.shap_value > 0 : c.shap_value < 0))
    .slice(0, limit)
    .map((c) => `${c.feature} (SHAP ${c.shap_value > 0 ? '+' : ''}${c.shap_value.toFixed(3)})`)
}

export const orMissing = (value, suffix = '') =>
  value === undefined || value === null || Number.isNaN(value) ? 'Not recorded' : `${value}${suffix}`

/** Full reference for a record in the verified literature index. */
export function formatReference(article) {
  const details = [article.authors, article.title, article.journal].filter(Boolean).join('. ')
  return `${details}${article.year ? ` (${article.year})` : ''}. PMID ${article.pmid}`
}
