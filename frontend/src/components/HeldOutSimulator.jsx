import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { request } from '../api/http'
import { queries } from '../api/queries'
import { base, fmt, delta, control } from './causalReport'

const button = 'rounded-lg px-4 py-2 bg-teal-300 text-slate-950 font-semibold disabled:opacity-50'

function Perturb({ row, id }) {
  const [value, setValue] = useState(String(row.value))
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  async function run(event) {
    event.preventDefault()
    setBusy(true)
    try {
      setResult(await request(base+'/counterfactual',
        {body:{sample_id:id, feature:row.feature, value:Number(value)}}))
    } catch (e) { setResult({error:e.message}) }
    finally { setBusy(false) }
  }
  return <>
    <p>TreeSHAP (log odds) · Raw {fmt(row.raw_shap)} · Proxy-excluded {fmt(row.excluded_shap)}
      {' '} · Cohort risk difference {fmt(row.ate)} · {row.tag}</p>
    <form onSubmit={run} className="flex flex-wrap gap-3 items-end">
      <label>Observed {row.value} · Training range {row.low} – {row.high}
        <input type="number" required disabled={busy} className={control+' block mt-2'}
          min={row.low} max={row.high} step={row.discrete ? 1 : 'any'} value={value}
          onChange={e => { setValue(e.target.value); setResult(null) }} /></label>
      <button disabled={busy} className={button}>Simulate change</button>
    </form>
    {row.group === 'taxon' && <p>Other species are rescaled proportionally to preserve the sample total.</p>}
    {result?.error && <p role="alert">{result.error}</p>}
    {result?.predictions && <div aria-live="polite">{Object.entries(result.predictions).map(([key,p]) =>
      <p key={key}>{key === 'raw' ? 'Raw' : 'Proxy-excluded'} · {fmt(p.before)} → {fmt(p.after)} ({delta(p.shift)})</p>)}
      <p className="text-amber-900 dark:text-amber-300 font-medium">{result.uncertainty}</p></div>}
  </>
}

export default function HeldOutSimulator({ id }) {
  const { data, error } = useQuery(queries.heldOut(id))
  const [index, select] = useState(0)
  const [evidence, show] = useState(null)
  if (!data) return <p>{error?.message || 'Loading held-out sample…'}</p>
  const row = data.rows[index]
  return <>
    <label className="block">Ranked feature <select className={control} value={index} onChange={e => select(Number(e.target.value))}>
      {data.rows.map((r,i) => <option key={r.feature} value={i}>{r.feature}</option>)}</select></label>
    <Perturb key={index} row={row} id={id}/>
    <button className={control} disabled={evidence?.loading} onClick={async () => {
      show({loading:true})
      try { show(await request(base+'/explain', {body:{sample_id:id}})) }
      catch (e) { show({error:e.message}) }
    }}>AIRA · Retrieve verified background</button>
    {evidence && <div>{evidence.error || (evidence.loading ? 'Retrieving…' : evidence.context)}
      {evidence.groups && <div className="grid gap-3 sm:grid-cols-2 my-3">
        {['proxy','taxon'].map(group => <div key={group} className="rounded-lg border border-surface-600 p-3">
          <strong>{group === 'proxy' ? 'Medication proxies' : 'Microbial signals'}</strong>
          <p className="text-xs mt-1">Largest absolute raw TreeSHAP · log odds</p>
          {[...evidence.groups[group]].sort((a,b) => Math.abs(b.raw_shap)-Math.abs(a.raw_shap))
            .slice(0,3).map(r => <p className="mt-2" key={r.feature}>{r.feature} · {fmt(r.raw_shap)}
              <small className="block">{r.tag}</small></p>)}
        </div>)}
      </div>}
      {evidence.sources?.length === 0 && <p>No verified summary returned.</p>}
      {evidence.sources?.map(s => <p className="mt-3" key={s.pmid}>
        <a className="text-teal-800 dark:text-teal-300 underline" href={s.url}>PMID {s.pmid}</a> · {s.summary}</p>)}</div>}
  </>
}
