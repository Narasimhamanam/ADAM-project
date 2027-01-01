import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { request } from '../../api/http'
import { queries } from '../../api/queries'
import { featureName } from '../../content/features'
import { number, signed } from '../../content/format'
import Button from '../ui/Button'
import { Select, TextField } from '../ui/Field'
import Loaded from '../ui/Loaded'
import Notice from '../ui/Notice'
import Table from '../ui/Table'
import Term from '../ui/Term'

const MODELS = { raw: 'All inputs', excluded: 'Medicines left out' }

function Change({ sample, row }) {
  const [value, setValue] = useState(String(row.value))
  const run = useMutation({ mutationFn: () => request('/research/causal/counterfactual', { body: { sample_id: sample, feature: row.feature, value: Number(value) } }) })
  const wrong = value.trim() === '' || !Number.isFinite(Number(value)) || Number(value) < row.low || Number(value) > row.high || (row.discrete && !Number.isInteger(Number(value)))
  return <>
    <form className="flex flex-wrap items-start gap-3" onSubmit={event => { event.preventDefault(); if (!wrong) run.mutate() }}>
      <TextField className="w-60" label="New value" inputMode="decimal" value={value} onChange={next => { setValue(next); run.reset() }}
        hint={`Recorded: ${row.value}. Allowed: ${row.low} to ${row.high}${row.discrete ? ', whole numbers' : ''}.`}
        error={wrong && value !== '' ? `Enter a ${row.discrete ? 'whole ' : ''}number from ${row.low} to ${row.high}.` : ''}/>
      <Button type="submit" variant="primary" className="mt-[1.6875rem]" disabled={wrong} busy={run.isPending && 'Calculating…'}>See the new scores</Button>
    </form>
    {row.group === 'taxon' && <p className="text-sm text-muted">The other species are scaled so that the sample still adds up to 100%.</p>}
    {run.error && <p role="alert" className="field-error">{run.error.message}</p>}
    <div aria-live="polite">{run.data && <>
      <Table caption={`Scores if ${featureName(row.feature)} were ${value}`} columns={['Model', { label: 'Before', number: true }, { label: 'After', number: true }, { label: 'Change', number: true }]}
        rows={Object.entries(run.data.predictions).map(([key, score]) => [MODELS[key] ?? key, number(score.before), number(score.after), signed(score.shift)])}/>
      <Notice tone="unsure"><p>{run.data.uncertainty}</p></Notice></>}</div>
  </>
}

function Background({ sample }) {
  const ask = useMutation({ mutationFn: () => request('/research/causal/explain', { body: { sample_id: sample } }) })
  const { data } = ask
  return <div className="grid gap-4">
    <Button className="w-fit" busy={ask.isPending && 'Looking…'} onClick={() => ask.mutate()}>Show checked background for this sample</Button>
    {ask.error && <p role="alert" className="field-error">{ask.error.message}</p>}
    {data && <div role="status" className="grid gap-4">
      <p>{data.context}</p>
      {[['proxy', 'Medicines'], ['taxon', 'Bacteria']].map(([group, title]) => data.groups?.[group]?.length > 0 && <Table key={group} caption={`${title} that moved this score most`}
        columns={['Input', { label: 'Push (log odds)', number: true }, 'Cohort result']}
        rows={[...data.groups[group]].sort((a, b) => Math.abs(b.raw_shap) - Math.abs(a.raw_shap)).slice(0, 3).map(row => [featureName(row.feature), signed(row.raw_shap), row.tag.replaceAll('-', ' ')])}/>)}
      {data.sources?.length ? <ul className="grid gap-3">{data.sources.map(source => <li key={source.pmid}><a className="link" href={source.url} target="_blank" rel="noreferrer">PubMed {source.pmid}</a><p>{source.summary}</p></li>)}</ul>
        : <p>No checked summary was returned for these inputs.</p>}
    </div>}
  </div>
}

/** Change one recorded value and see how two models that never saw this participant respond. */
export function Simulator({ sample }) {
  const query = useQuery(queries.heldOut(sample))
  const [chosen, choose] = useState('')
  return <Loaded query={query} what="this sample's inputs">{({ rows }) => {
    const row = rows.find(({ feature }) => feature === chosen) ?? rows[0]
    return <div className="grid gap-6">
      <Select className="max-w-md" label="Value to change" value={row.feature} onChange={choose} options={rows.map(({ feature }) => [feature, featureName(feature)])}/>
      <dl className="facts">
        <div><dt>Push on the score, all inputs</dt><dd>{signed(row.raw_shap)} <Term term="logodds">log odds</Term></dd></div>
        <div><dt>Push with medicines left out</dt><dd>{signed(row.excluded_shap)} log odds</dd></div>
        <div><dt>Difference across the cohort</dt><dd>{signed(row.ate)}</dd></div>
      </dl>
      <Change key={row.feature} sample={sample} row={row}/>
      <Background key={`${sample} background`} sample={sample}/>
    </div>
  }}</Loaded>
}

export default function WhatIf({ visits }) {
  const [chosen, choose] = useState('')
  const sample = chosen || visits.at(-1).id
  return <section aria-labelledby="what-if-title">
    <h3 id="what-if-title" className="text-xl">Change one value and score it again</h3>
    <p className="prose mt-1 mb-6">Two models score the result. Neither saw this participant, and both were fitted on fewer people than the model behind the visit scores, so the numbers differ. This shows how the models behave, not what would happen to the person.</p>
    {visits.length > 1 && <Select className="mb-6 max-w-xs" label="Visit" value={sample} onChange={choose} options={visits.map(({ id, day }) => [id, `Day ${day}, sample ${id}`])}/>}
    <Simulator key={sample} sample={sample}/>
  </section>
}
