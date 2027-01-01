/** What search can find. Kept apart from the window that shows it. */
import { GLOSSARY } from '../../content/glossary'
import { label, plural } from '../../content/format'
import { DESTINATIONS } from '../layout/navigation'

// Other words people may know a page by, including its name in earlier versions.
const ALSO = {
  '/overview': 'home dashboard result',
  '/patients': 'patients explorer trajectory longitudinal visits digital twin what if',
  '/patients/compare': 'two people side by side',
  '/analyze': 'predict score workflow shap xgboost agents',
  '/reports': 'pdf download print sample',
  '/evidence/reliability': 'rigor performance leakage calibration conformal validation',
  '/evidence/medicines': 'causal drugs ppi confounding counterfactual',
  '/evidence/published': 'literature papers pubmed genera direction',
  '/evidence/cohorts': 'alzbiom external second cohort',
  '/evidence/datasets': 'data integrity columns',
  '/assistant': 'chat question literature research assistant',
}
const PAGES = [
  ...DESTINATIONS.flatMap(({ label: group, pages }) => pages.map(([to, name]) => ({ id: to, to, name, detail: group === name ? '' : group, also: ALSO[to] ?? '' }))),
  { id: '/glossary', to: '/glossary', name: 'What the terms mean', detail: '', also: 'glossary help definitions' },
  { id: '/settings', to: '/settings', name: 'Settings', detail: '', also: 'theme dark light api' },
]
const TERMS = Object.entries(GLOSSARY).map(([id, { name, meaning }]) => ({ id: `term-${id}`, to: `/glossary#${id}`, name, detail: meaning }))

const has = (text, words) => words.every(word => text.toLowerCase().includes(word))
/** Names that start with what was typed come first. */
const first = query => (a, b) => b.name.toLowerCase().startsWith(query) - a.name.toLowerCase().startsWith(query)
const person = ({ subject_id, observation_count, diagnosis_label }) =>
  ({ id: `person-${subject_id}`, to: `/patients?participant=${encodeURIComponent(subject_id)}`, name: subject_id, detail: `${plural(observation_count, 'visit')}, ${label(diagnosis_label)}` })

function people(subjects, query) {
  const matches = []
  for (const subject of subjects) {
    if (subject.subject_id.toLowerCase().includes(query)) matches.push(person(subject))
    for (const sample of subject.sample_ids ?? []) if (sample.toLowerCase().includes(query)) {
      matches.push({ id: `sample-${sample}`, to: `${person(subject).to}&visit=${encodeURIComponent(sample)}`, name: sample, detail: `visit of ${subject.subject_id}, ${label(subject.diagnosis_label)}` })
    }
  }
  return matches.sort((a, b) => first(query)(a, b) || a.name.localeCompare(b.name, 'en', { numeric: true })).slice(0, 6)
}

/** Groups of results, best first. With nothing typed: recently viewed participants, then every page. */
export function find(text, { subjects = [], recent = [] } = {}) {
  const query = text.trim().toLowerCase()
  if (!query) return [
    { name: 'Recently viewed', items: recent.map(id => ({ id: `recent-${id}`, to: `/patients?participant=${encodeURIComponent(id)}`, name: id, detail: '' })) },
    { name: 'Pages', items: PAGES },
  ].filter(({ items }) => items.length)
  const words = query.split(/\s+/)
  const named = ({ items }) => items.some(({ name }) => name.toLowerCase().startsWith(query))
  const found = [
    { name: 'Pages', items: PAGES.filter(({ name, detail, also }) => has(`${name} ${detail} ${also}`, words)).sort(first(query)).slice(0, 5) },
    { name: 'Participants and samples', items: people(subjects, query) },
    { name: 'Terms', items: TERMS.filter(({ name }) => has(name, words)).sort(first(query)).slice(0, 4) },
  ].sort((a, b) => named(b) - named(a))
  return [...found,
    { name: 'Published research', items: [{ id: 'ask', to: `/assistant?ask=${encodeURIComponent(text.trim().slice(0, 500))}`, name: 'Ask AIRA', detail: text.trim() }] },
  ].filter(({ items }) => items.length)
}
