/**
 * One row per visit. The model's own inputs hold 0 where nothing was recorded, so recorded health
 * values come from the history, which keeps the gaps.
 */
export const visitsOf = history => (history?.observations ?? []).map((observation, index) => {
  const recorded = history.history?.observations?.[index] ?? {}
  return {
    id: observation.sample_id,
    day: observation.study_day,
    date: observation.sample_date,
    score: observation.ad_probability,
    clinical: recorded.clinical_values ?? {},
    age: observation.clinical_features?.age,
    diversity: observation.diversity_metrics ?? {},
    species: observation.key_species_abundance ?? {},
    features: observation.shap_explanation?.top_features,
    taxaRecorded: recorded.microbiome_taxa_recorded,
    sincePrevious: recorded.days_since_previous_sample,
  }
})

/** What changed between two visits. A value missing from either one is never compared. */
export function changeBetween(before, after) {
  if (before == null || after == null) return null
  return Math.round((after - before) * 1000) / 1000
}

export const CLINICAL = [
  ['clinical_frailty_scale', 'Clinical frailty scale'],
  ['malnutrition_indicator_sco', 'Malnutrition indicator'],
  ['ppi', 'Proton pump inhibitor'],
  ['abx6mo', 'Antibiotics in past 6 months'],
  ['hopsn', 'Hospital stay'],
]
export const YES_NO = new Set(['ppi', 'abx6mo', 'hopsn'])
