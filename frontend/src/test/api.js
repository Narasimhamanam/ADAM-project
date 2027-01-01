/**
 * Invented records for tests, in the shape the API uses. No real participant or sample is here.
 */
import { vi } from 'vitest'

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

const PEOPLE = [
  { subject_id: 'T-01', observation_count: 3, follow_up_days: 90, diagnosis_label: 0, diagnosis_status: 'Control', sample_ids: ['S1', 'S2', 'S3'], is_longitudinal: true },
  { subject_id: 'T-02', observation_count: 1, follow_up_days: 0, diagnosis_label: 1, diagnosis_status: "Alzheimer's", sample_ids: ['S4'], is_longitudinal: false },
  { subject_id: 'T-03', observation_count: 2, follow_up_days: 30, diagnosis_label: 1, diagnosis_status: "Alzheimer's", sample_ids: ['S5', 'S6'], is_longitudinal: true },
]
const SAMPLES = PEOPLE.flatMap(person => person.sample_ids.map(sample_id => (
  { sample_id, study_id: person.subject_id, alzheimers: person.diagnosis_label, age: 80, gender: 'Female', clinical_frailty_scale: 4 })))

const visit = (sample_id, study_day, ad_probability, frailty) => ({
  observation: {
    sample_id, study_day, sample_date: '2001-01-01', ad_probability, ad_prediction: Number(ad_probability >= .5),
    // The model is given 0 where nothing was recorded. The history below keeps the gap.
    clinical_features: { age: 80, male: 0, clinical_frailty_scale: frailty ?? 0, malnutrition_indicator_sco: 1, ppi: 0, abx6mo: 1, hopsn: 0 },
    diversity_metrics: { shannon_index: 3 - study_day / 100, simpson_index: .9, berger_parker_dominance: .2, bray_curtis_to_baseline: study_day ? .4 : 0 },
    key_species_abundance: { 'Example species': 1.5 },
    shap_explanation: { base_value: .1, top_features: [
      { feature: 'clinical_frailty_scale', feature_value: 4, shap_value: -.8 },
      { feature: 'Example species', shap_value: .5 }] },
  },
  recorded: {
    days_since_previous_sample: study_day ? 45 : null, microbiome_taxa_recorded: 940,
    clinical_values: { clinical_frailty_scale: frailty, malnutrition_indicator_sco: 1, ppi: 0, abx6mo: 1, hopsn: 0 },
  },
})
const VISITS = [visit('S1', 0, .12, 4), visit('S2', 45, .31, null), visit('S3', 90, .62, 6)]

function history(id, until) {
  const visits = id === 'T-01' ? VISITS.filter(({ observation }) => until == null || observation.study_day <= until) : [VISITS[0]]
  const person = PEOPLE.find(({ subject_id }) => subject_id === id)
  return {
    subject_id: id, observation_count: visits.length, total_available_observations: 3, follow_up_days: visits.at(-1).observation.study_day,
    max_observed_day: 90, baseline_day: 0, latest_day: visits.at(-1).observation.study_day, diagnosis_label: person.diagnosis_label, diagnosis_status: person.diagnosis_status,
    horizon_warning: until > 90 ? 'No observed data are available beyond Day 90.' : null,
    observations: visits.map(({ observation }) => observation),
    history: { distinct_observed_days: visits.length, longest_gap_days: 45, later_samples_excluded: 3 - visits.length, microbiome_taxa_total: 940, observations: visits.map(({ recorded }) => recorded) },
  }
}

const PREDICTION = model => ({
  model_name: model, sample_id: 'S1', alzheimers_risk_probability: { xgboost: .18, randomforest: .42, logisticregression: .07 }[model],
  predicted_label: 0, risk_level: 'Low Risk', fitted_with_participant: true,
  feature_contributions: [{ feature: 'clinical_frailty_scale', feature_value: 4, shap_value: -.8 }, { feature: 'Example species', shap_value: .5 }],
})

const ROUTES = [
  [/\/ml\/samples/, () => SAMPLES],
  [/\/trajectory\/subjects\?|\/trajectory\/subjects$/, () => ({ total_subjects: 3, subjects: PEOPLE })],
  [/\/trajectory\/subjects\/([^/?]+)\/sample\/[^/]+\/literature/, () => ({ articles: [], index_status: 'unavailable' })],
  [/\/trajectory\/subjects\/([^/?]+)\?(.*)/, ([, id, query]) => {
    const until = new URLSearchParams(query).get('max_horizon_day')
    return history(id, until == null ? undefined : Number(until))
  }],
  [/\/trajectory\/compare/, (match, body) => ({ comparisons: body.subject_ids.map(subject_id => ({
    subject_id, diagnosis_status: 'Control', observation_count: 3, follow_up_days: 90, baseline_probability: .12, latest_probability: .62,
    probability_change_percentage_points: 50, trajectory_direction: 'Increasing', baseline_shannon: 3, latest_shannon: 2.1 })) })],
  [/\/research\/digital-twin\/[^/]+\/([^/?]+)/, ([, id]) => ({
    participant_id: id, sex: 'Female', baseline_age: 80, clinical_matches: [{ participant_id: 'T-03', sample_id: 'S5', similarity: .91, closest_features: ['age'], recorded_label: 1 }] })],
  [/\/research\/causal\/sample\//, () => ({ rows: [{ feature: 'PPI', group: 'proxy', tag: 'Medication-Proxy', value: 0, low: 0, high: 1, discrete: true, raw_shap: .1, excluded_shap: 0, ate: -.28 }] })],
  [/\/samples\/(NOPE\d)/, () => json({ detail: 'Sample not found' }, 404)],
  [/\/samples\/([^/?]+)/, ([, sample_id]) => ({ sample_id, study_id: 'T-01', day: 0, date_sample: '2001-01-01', age: 80, male: 0, alzheimers: 0, clinical_frailty_scale: 4, malnutrition_indicator_sco: 1, ppi: 0, abx6mo: 1, hopsn: null })],
  [/\/ml\/predict/, (match, body) => ({ ...PREDICTION(body.model_name), sample_id: body.sample_id })],
  [/\/ml\/workflow\/execute/, (match, body) => ({
    sample_id: body.sample_id, study_id: 'T-01', actual_diagnosis: 0, fitted_with_participant: false,
    computational_agent: { ml_prediction: { probability: .18 }, shap_explanation: { all_contributions: PREDICTION('xgboost').feature_contributions } },
    summarization_agent: { summary_text: 'Summary from a fixed template.', is_fallback: true, citations: [] },
    final_result: { adam_prediction: 'Cognitive Normal (Control)', is_fallback: true },
  })],
  [/\/system\/info/, () => ({ app_name: 'ADAM-1', version: '1', environment: 'test', python_version: '3.12', pgvector_enabled: true })],
]

/** Answers every API call from the invented records. fetch is a mock, so a test can change one reply. */
export function fakeApi() {
  return vi.fn(async (url, options = {}) => {
    const path = new URL(String(url), 'http://site.test').href
    for (const [pattern, reply] of ROUTES) {
      const match = path.match(pattern)
      if (!match) continue
      const body = reply(match, options.body ? JSON.parse(options.body) : undefined)
      return body instanceof Response ? body : json(body)
    }
    return json({ detail: 'Not in the test API: ' + path }, 404)
  })
}
