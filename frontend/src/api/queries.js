/**
 * Every read the site makes, in one place. Pages that ask for the same thing share one request.
 *
 * recorded  cohort-level results that change only with a release. They ship with the site
 *           (backend/app/research/export_recorded.py writes them), so they work without the API.
 * live      participant records, which are only ever served by the API.
 */
import { queryOptions } from '@tanstack/react-query'
import { request } from './http'

const shipped = (name, load) => queryOptions({
  queryKey: ['recorded', name],
  queryFn: () => load().then(file => file.default),
  staleTime: Infinity,
  gcTime: Infinity,
})

export const recorded = {
  rigor: shipped('rigor', () => import('../data/rigor.json')),
  nested: shipped('nested', () => import('../data/nested.json')),
  causal: shipped('causal', () => import('../data/causal.json')),
  literature: shipped('literature', () => import('../data/literature.json')),
  datasets: shipped('datasets', () => import('../data/datasets.json')),
  integrity: shipped('integrity', () => import('../data/integrity.json')),
  followup: shipped('followup', () => import('../data/followup.json')),
}

const at = encodeURIComponent
const live = (path, options) => queryOptions({
  queryKey: ['api', path],
  queryFn: ({ signal }) => request(path, { signal }),
  ...options,
})

export const queries = {
  samples: () => live('/ml/samples?limit=350'),
  sample: id => live(`/samples/${at(id)}`),
  participants: () => live('/trajectory/subjects'),
  history: (id, { explain = false, until } = {}) =>
    live(`/trajectory/subjects/${at(id)}?include_shap=${explain}${until == null ? '' : `&max_horizon_day=${until}`}`),
  profile: id => live(`/research/digital-twin/ADAM1_BASELINE/${at(id)}`),
  visitLiterature: (participant, sample) =>
    live(`/trajectory/subjects/${at(participant)}/sample/${at(sample)}/literature`),
  heldOut: id => live(`/research/causal/sample/${at(id)}`),
  capabilities: () => live('/trajectory/capabilities'),
  system: () => live('/system/info', { staleTime: 60_000 }),
}
