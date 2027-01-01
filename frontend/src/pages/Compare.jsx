import React from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { X } from 'lucide-react'
import { queries } from '../api/queries'
import { ParticipantSearch } from '../components/SampleSearch'
import Loaded from '../components/ui/Loaded'
import Table from '../components/ui/Table'
import { number, percent, signed } from '../content/format'

const MOST = 5

export default function Compare() {
  const [params, setParams] = useSearchParams()
  const ids = [...new Set((params.get('ids') ?? '').split(',').map(id => id.trim().toUpperCase()).filter(Boolean))].slice(0, MOST)
  const choose = next => setParams(next.length ? { ids: next.join(',') } : {}, { replace: true })
  const query = useQuery({ ...queries.comparison(ids), enabled: ids.length > 1, placeholderData: keepPreviousData })
  return <>
    <div className="page-intro"><h1>Compare participants</h1>
      <p>First and latest scores, and how far gut diversity moved, for up to {MOST} people. These are differences in records, not in health.</p></div>
    <div className="flex flex-wrap items-end gap-3">
      {ids.length < MOST && <ParticipantSearch className="w-72" label={ids.length ? 'Add another participant' : 'First participant'} onChoose={id => choose([...new Set([...ids, id])])}/>}
      <ul className="flex flex-wrap gap-2" aria-label="Chosen participants">{ids.map(id => <li key={id} className="chosen">{id}
        <button type="button" className="icon-button" aria-label={`Remove ${id}`} onClick={() => choose(ids.filter(other => other !== id))}><X size={18} aria-hidden="true"/></button></li>)}</ul>
    </div>
    <div className="mt-8">
      {ids.length < 2 ? <p>{ids.length ? 'Add one more participant to compare.' : 'Choose two or more participants.'}</p>
        : <Loaded query={query} what="the comparison" height="10rem">{({ comparisons }) => <Table caption="Recorded follow-up"
          columns={['Participant', 'Recorded label', { label: 'Visits', number: true }, { label: 'Days followed', number: true }, { label: 'First score', number: true }, { label: 'Latest score', number: true }, { label: 'Change', number: true }, { label: 'First diversity', number: true }, { label: 'Latest diversity', number: true }]}
          rows={comparisons.map(person => [<Link key="to" className="link" to={`/patients?participant=${person.subject_id}`}>{person.subject_id}</Link>, person.diagnosis_status, person.observation_count, person.follow_up_days,
            percent(person.baseline_probability, 1), percent(person.latest_probability, 1), `${signed(person.probability_change_percentage_points, 1)} points`, number(person.baseline_shannon, 2), number(person.latest_shannon, 2)])}/>}</Loaded>}
    </div>
  </>
}
