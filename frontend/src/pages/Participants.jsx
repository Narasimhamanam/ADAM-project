import React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { queries } from '../api/queries'
import Record from '../components/participants/Record'
import Button from '../components/ui/Button'
import { Select, TextField } from '../components/ui/Field'
import Loaded from '../components/ui/Loaded'
import Tag from '../components/ui/Tag'
import { recent, useRecent } from '../hooks/useRecent'
import { plural } from '../content/format'

const FILTERS = ['q', 'label', 'visits']
const LABELS = [['', 'All'], ['case', "Alzheimer's"], ['control', 'Control']]
const VISITS = [['', 'Any number'], ['many', 'More than one'], ['one', 'One']]

const matches = ({ q, label, visits }) => person =>
  (!q || person.subject_id.toLowerCase().includes(q.toLowerCase()) || person.sample_ids?.some(id => id.toLowerCase().includes(q.toLowerCase())))
  && (!label || (person.diagnosis_label === 1) === (label === 'case'))
  && (!visits || (person.observation_count > 1) === (visits === 'many'))

export default function Participants() {
  const [params, setParams] = useSearchParams()
  const people = useQuery(queries.participants())
  const client = useQueryClient()
  const start = id => { client.prefetchQuery(queries.history(id, { explain: true })); client.prefetchQuery(queries.profile(id)) }
  const chosen = params.get('participant')?.trim().toUpperCase()
  const viewed = useRecent()
  const filters = Object.fromEntries(FILTERS.map(name => [name, params.get(name) ?? '']))

  // Filters stay in the address, so a filtered list can be shared. Everything else belongs to one record.
  const kept = Object.entries(filters).filter(([, value]) => value)
  const address = more => { const query = new URLSearchParams([...kept, ...Object.entries(more)]).toString(); return query ? `/patients?${query}` : '/patients' }
  const filter = (name, value) => setParams(current => { const next = new URLSearchParams(current); if (value) next.set(name, value); else next.delete(name); return next }, { replace: true })
  const clear = () => setParams(current => { const next = new URLSearchParams(current); FILTERS.forEach(name => next.delete(name)); return next }, { replace: true })

  return <div className="explorer" data-open={chosen ? 'record' : 'list'}>
    <section className="explorer-list" aria-label="Choose a participant">
      <h1>Participants</h1>
      <div className="mt-4 grid gap-4">
        <TextField label="Participant or sample ID" type="search" value={filters.q} onChange={value => filter('q', value)}/>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Recorded label" options={LABELS} value={filters.label} onChange={value => filter('label', value)}/>
          <Select label="Visits" options={VISITS} value={filters.visits} onChange={value => filter('visits', value)}/>
        </div>
        {!chosen && !kept.length && viewed.length > 0 && <div className="recent">
          <h2 id="recent-title">Recently viewed</h2><Button variant="quiet" aria-label="Clear recently viewed" onClick={recent.clear}>Clear</Button>
          <ul aria-labelledby="recent-title">{viewed.map(id => <li key={id}><Link to={address({ participant: id })}>{id}</Link></li>)}</ul></div>}
      </div>
      <Loaded query={people} what="the participant list" height="24rem">{({ subjects }) => {
        const shown = subjects.filter(matches(filters))
        return <>
          <p className="mt-4 mb-2 text-sm text-muted" role="status">{shown.length === subjects.length ? `${subjects.length} participants` : `${shown.length} of ${subjects.length} participants`}</p>
          {shown.length === 0 && <div className="grid justify-items-start gap-3 py-4"><p>No participant matches these filters.</p><Button onClick={clear}>Clear filters</Button></div>}
          <ul aria-label="Participants" className="people">
            {shown.map(person => <li key={person.subject_id}>
              <Link to={address({ participant: person.subject_id })} aria-current={person.subject_id === chosen ? 'true' : undefined}
                onPointerDown={() => start(person.subject_id)}>
                <strong data-person={person.subject_id}>{person.subject_id}</strong><Tag diagnosis={person.diagnosis_label === 1}/>
                <span>{plural(person.observation_count, 'visit')}{person.follow_up_days > 0 && ` over ${plural(person.follow_up_days, 'day')}`}</span>
              </Link></li>)}
          </ul>
        </>
      }}</Loaded>
    </section>
    {chosen ? <Record key={chosen} id={chosen} back={address({})}/>
      : <section className="explorer-start" aria-label="How to read a record">
        <h2 className="text-2xl">Choose a participant</h2>
        <p className="mt-2">A record shows every visit, the model&apos;s score at each one, and what moved that score up or down.</p>
        <p className="mt-2">The label beside each ID is the diagnosis recorded in the study. Scores come from a model that never saw that participant.</p>
      </section>}
  </div>
}
