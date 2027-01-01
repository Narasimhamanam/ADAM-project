import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { recorded } from '../../api/queries'
import { TextField } from '../../components/ui/Field'
import Table from '../../components/ui/Table'
import Tag from '../../components/ui/Tag'

const figure = label => ({ label, number: true })
const count = value => value?.toLocaleString('en-US') ?? 'Not recorded'
const words = status => { const text = status?.replaceAll('_', ' ').toLowerCase() ?? 'unknown'; return text[0].toUpperCase() + text.slice(1) }
const Name = ({ set }) => <>{set.official_url ? <a className="link" href={set.official_url} target="_blank" rel="noreferrer">{set.name}</a> : set.name}<span className="block font-normal text-muted">{set.accession ?? 'No accession'}</span></>

export default function Datasets() {
  const { data } = useQuery(recorded.datasets)
  const { data: integrity } = useQuery(recorded.integrity)
  const [text, setText] = useState('')
  if (!data || !integrity) return null
  const sets = data.datasets.filter(set => [set.name, set.dataset_id, set.accession].some(value => value?.toLowerCase().includes(text.toLowerCase())))
  const here = sets.filter(set => set.downloaded_unique_participants > 0), elsewhere = sets.filter(set => !(set.downloaded_unique_participants > 0))
  return <>
    <div className="page-intro"><h1>Datasets</h1>
      <p>What the results rest on, and which other cohorts exist.</p></div>
    <TextField className="max-w-sm" type="search" label="Find a dataset by name or accession" value={text} onChange={setText}/>
    <section className="section mt-8"><h2>Used to fit the models</h2>
      {here.length ? <div className="mt-4"><Table hideCaption caption="Datasets used to fit the models" columns={['Dataset', figure('People held'), figure('People enrolled'), 'Measured', 'Terms', 'Checked against the source']}
        rows={here.map(set => [<Name key="name" set={set}/>, set.downloaded_unique_participants, count(set.enrolled_participants), (set.modalities ?? []).join(', '), set.license_or_dua || 'Not verified', set.audit_reconciliation_notes || 'No note'])}/></div>
        : <p className="mt-3">None match “{text}”.</p>}
    </section>
    <section className="section"><h2>Other cohorts</h2>
      <p>None of their records are kept here. The AlzBiom cross-sectional cohort was used once, to test the bacteria-only model, and only the result was saved. The rest have not been used.</p>
      {elsewhere.length ? <div className="mt-4"><Table hideCaption caption="Other cohorts" columns={['Dataset', figure('People enrolled'), 'Access', 'Terms']}
        rows={elsewhere.map(set => [<Name key="name" set={set}/>, count(set.enrolled_participants), words(set.access_status), set.license_or_dua || 'Not verified'])}/></div>
        : <p className="mt-3">None match “{text}”.</p>}
    </section>
    <section className="section" id="checks"><h2>Checks on the ADAM-1 data</h2>
      <p>{integrity.samples} samples, {integrity.subjects} people and {integrity.cells.toLocaleString('en-US')} table cells were checked.</p>
      <div className="mt-4"><Table hideCaption caption="Data checks" stack={false} columns={['Check', figure('Found'), 'Result']}
        rows={Object.entries(integrity.checks).map(([name, count]) => [name, count, <Tag key="tag" tone={count ? 'unsure' : undefined}>{count ? 'Review' : 'Passed'}</Tag>])}/></div>
      <p className="mt-3 prose text-sm text-muted">Whether any person appears in two cohorts has not been checked, because the other datasets do not share matching records.</p>
    </section>
  </>
}
