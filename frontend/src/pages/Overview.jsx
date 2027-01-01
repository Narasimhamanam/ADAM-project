import React, { useState } from 'react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { queries, recorded } from '../api/queries'
import summary from '../data/summary.json'
import ValidationStatus from '../components/ValidationStatus'

export default function Overview() {
  const [id, setId] = useState('')
  const wanted = id.trim().toLowerCase()
  const { data: registry } = useQuery(recorded.datasets)
  const { data: samples, error } = useQuery({ ...queries.samples(), enabled: Boolean(wanted) })
  const rows = wanted ? samples?.filter(s => s.sample_id.toLowerCase().includes(wanted)) : undefined
  return <div className="space-y-5"><h1 className="text-xl font-bold">ADAM research dashboard</h1>
    <div className="grid gap-3 sm:grid-cols-3">
      <Link className="card p-4" to="/patients">Recorded visits · {summary.cohort.visits}</Link>
      <Link className="card p-4" to="/patients">Participants · {summary.cohort.participants}</Link>
      <Link className="card p-4" to="/research">Cataloged datasets · {registry?.datasets.length}</Link>
    </div><ValidationStatus />
    <section className="card p-4 space-y-2"><label>Find a research record <input className="bg-surface-900 border rounded p-2" value={id} onChange={e => setId(e.target.value)} placeholder="Sample ID" /></label>
      {rows?.slice(0, 5).map(s => <p key={s.sample_id}><Link className="underline text-accent-400" to={'/reports?sample=' + encodeURIComponent(s.sample_id)}>{s.sample_id} · {s.study_id}</Link></p>)}
      {error && <p>{error.message}</p>}{rows?.length === 0 && <p>No matching record.</p>}
    </section></div>
}
