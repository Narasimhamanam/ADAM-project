import React from 'react'
import { Link } from 'react-router'
import { recorded, label, yesNo } from '../../content/format'
import Loaded from '../ui/Loaded'
import Table from '../ui/Table'
import Term from '../ui/Term'
import { CLINICAL, visitsOf, YES_NO } from './visits'

const DIVERSITY = [
  ['shannon_index', <Term key="term" term="shannon"/>, 2],
  ['simpson_index', 'Simpson diversity', 3],
  ['berger_parker_dominance', 'Share of the largest species', 3],
  ['bray_curtis_to_baseline', <Term key="term" term="braycurtis">Distance from first visit</Term>, 3],
]

/** Recorded measurements, one column per visit, then people with similar health values. */
export default function Measurements({ history, profile }) {
  const visits = visitsOf(history)
  const columns = ['Measure', ...visits.map(({ id, day }) => ({ key: id, number: true, label: <>Day {day}<span className="block font-mono font-normal">{id}</span></> }))]
  const rows = (names, read) => names.map(([key, name, digits]) => [name, ...visits.map(visit => read(visit, key, digits))])
  return <div className="grid gap-10">
    <Table caption="Health" columns={columns} stack={false} rows={[
      ['Age', ...visits.map(({ age }) => recorded(age))],
      ...rows(CLINICAL, (visit, key) => YES_NO.has(key) ? yesNo(visit.clinical[key]) : recorded(visit.clinical[key])),
    ]}/>
    <Table caption="Gut community" columns={columns} stack={false} rows={rows(DIVERSITY, (visit, key, digits) => recorded(visit.diversity[key], digits))}/>
    <Table caption="Species, share of the sample in percent" columns={columns} stack={false}
      rows={rows(Object.keys(visits[0].species).map(name => [name, <i key={name}>{name}</i>]), (visit, key) => recorded(visit.species[key], 2))}/>

    <section><h3 className="text-xl">People with similar health values</h3>
      <p className="prose mt-1 mb-4">Closest on age, frailty and malnutrition at the first visit. 1 means identical. This describes the records and has no known error range.</p>
      <Loaded query={profile} what="similar participants" height="8rem">{data => data.clinical_matches?.length ? <Table hideCaption caption="People with similar health values"
        columns={['Participant', 'Sample', { label: 'Similarity', number: true }, 'Closest on', 'Recorded label']}
        rows={data.clinical_matches.map(match => [<Link key="to" className="link" to={`/patients?participant=${match.participant_id}`}>{match.participant_id}</Link>,
          <span key="id" className="font-mono">{match.sample_id}</span>, match.similarity.toFixed(3), match.closest_features.map(key => CLINICAL.find(([name]) => name === key)?.[1] ?? key.replaceAll('_', ' ')).join(', '), label(match.recorded_label)])}/>
        : <p>No one is similar enough on these three values.</p>}</Loaded>
    </section>
  </div>
}
