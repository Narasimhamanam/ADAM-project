import React, { useState, useEffect } from 'react'
import { apiClient } from '../api/client'

const base = '/research/causal'
const fmt = n => Number.isFinite(n) ? n.toFixed(4) : '—'
const delta = n => (n > 0 ? '+' : '') + fmt(n)
const panel = 'card-raised p-5 space-y-4 overflow-x-auto'
const control = 'p-2 rounded-lg border border-surface-600 bg-surface-900 text-surface-50 max-w-full'
const button = 'rounded-lg px-4 py-2 bg-teal-300 text-slate-950 font-semibold disabled:opacity-50'
const table = 'w-full text-left text-sm tabular-nums [&_td]:p-3 [&_th]:p-3 [&_tr]:border-b [&_tr]:border-slate-700'
const metrics = { f1:'F1', roc_auc:'AUROC', subject_simultaneous_coverage:'All visits covered per subject',
  singleton_rate:'Singleton rate', singleton_error_rate:'Error among singletons' }

function useReport(path) {
  const [state, set] = useState({})
  useEffect(() => {
    let current = true
    apiClient.get(base + path, { timeout:120000 }).then(r => {
      if (current) set({ data:r.data })
    }).catch(e => { if (current) set({ error:e.message }) })
    return () => { current = false }
  }, [path])
  return state
}

function Comparison({ raw, excluded }) {
  return <section className={panel}>
    <h2 className="text-lg font-semibold">01 · Paired conformal benchmark</h2>
    <p>Five subject folds · α = 0.10 · Calibration uses each subject’s worst visit. Other than subject coverage, metrics count visits.</p>
    <table className={table}><thead><tr><th>Measure</th><th>Raw · {raw.predictors}</th>
      <th>Proxy-excluded · {excluded.predictors}</th><th>Change</th></tr></thead>
      <tbody>{Object.entries(metrics).map(([key, label]) => <tr key={key}>
        <td>{label}</td><td>{fmt(raw[key])}</td><td>{fmt(excluded[key])}</td>
        <td className="text-teal-800 dark:text-teal-300">{raw[key] == null || excluded[key] == null ? '—' : delta(excluded[key]-raw[key])}</td>
      </tr>)}</tbody></table>
  </section>
}

function Effects({ effects, method }) {
  const max = Math.max(1, ...effects.map(r => r.e_value || 0))
  return <section className={panel}>
    <h2 className="text-lg font-semibold">02 · Adjusted associations</h2>
    <p>{method}</p>
    <p>Ranked by mean absolute held-out TreeSHAP within each group. Longer bars indicate larger E-values. Proxy labels flag medication features regardless of effect size.</p>
    <table className={table}><thead><tr><th>Exposure above threshold</th><th>Adjusted Δ</th>
      <th>95% CI (nominal)</th><th>Holm p</th><th>E-value</th><th>Audit label</th></tr></thead>
      <tbody>{effects.map(r => <tr key={r.feature}><td>{r.feature}
        <small className="block text-surface-400">{r.group} · &gt; {r.above} · n = {r.exposed}</small></td>
        <td>{fmt(r.ate)}</td><td className="whitespace-nowrap">{r.ci?.map(fmt).join(' to ') || '—'}</td>
        <td>{fmt(r.p_holm)}</td>
        <td className="min-w-28">{fmt(r.e_value)}
          <div className="h-1 rounded bg-teal-600 dark:bg-teal-300" style={{width:100*(r.e_value || 0)/max+'%'}} /></td>
        <td><span className={'rounded-md px-2 py-1 whitespace-nowrap text-xs '+(
          r.group === 'proxy' ? 'bg-amber-950 text-amber-200' : r.tag === 'Holm-Significant-Association' ?
            'bg-teal-950 text-teal-200' : 'bg-slate-800 text-slate-200')}>{r.tag}</span></td>
      </tr>)}</tbody></table>
  </section>
}

const arrow = d => d > 0 ? 'Higher' : d < 0 ? 'Lower' : 'Split'

function Literature() {
  const { data, error } = useReport('/literature')
  if (!data) return <section className={panel}><p role="status">{error || 'Loading published directions…'}</p></section>
  const s = data.summary
  return <section className={panel}>
    <h2 className="text-lg font-semibold">03 · Published findings against this cohort</h2>
    <p>{data.corpus.records.toLocaleString('en-US')} PubMed abstracts screened to {data.corpus.cutoff} · {data.papers_with_direction} human
      studies state a direction for at least one genus found here · genera reported by {data.min_papers} or more papers are shown.</p>
    <p className="font-medium">This cohort matches the majority published direction for {s.agree} of {s.genera_with_direction} genera.
      {' '}Studies contradict each other for {s.genera_with_conflicting_papers} of {s.genera_compared}.</p>
    <table className={table}><thead><tr><th>Genus</th><th>Papers: higher in disease</th><th>Papers: lower</th>
      <th>Majority</th><th>This cohort</th><th>Cohort p (nominal)</th><th>Direction</th></tr></thead>
      <tbody>{data.genera.map(r => <tr key={r.genus}><td className="italic">{r.genus}</td><td>{r.higher}</td><td>{r.lower}</td>
        <td>{arrow(r.literature_direction)}</td><td>{arrow(r.cohort_direction)}</td><td>{fmt(r.p_value)}</td>
        <td>{r.agreement === null ? 'No majority' : r.agreement ? 'Same' : 'Opposite'}</td></tr>)}</tbody></table>
    <details><summary>Papers counted</summary><ul className="mt-2 columns-2 md:columns-4">
      {[...new Set(data.evidence.map(v => v.pmid))].map(id => <li key={id}>
        <a className="text-teal-800 dark:text-teal-300 underline" target="_blank" rel="noreferrer"
          href={'https://pubmed.ncbi.nlm.nih.gov/'+id+'/'}>PMID {id}</a></li>)}</ul></details>
    <p>{data.notice}</p>
  </section>
}

function Perturb({ row, id }) {
  const [value, setValue] = useState(String(row.value))
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  async function run(event) {
    event.preventDefault()
    setBusy(true)
    try {
      setResult((await apiClient.post(base+'/counterfactual',
        {sample_id:id, feature:row.feature, value:Number(value)})).data)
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

function Sample({ id }) {
  const { data, error } = useReport('/sample/'+encodeURIComponent(id))
  const [index, select] = useState(0)
  const [evidence, show] = useState(null)
  if (!data) return <p>{error || 'Loading held-out sample…'}</p>
  const row = data.rows[index]
  return <>
    <label className="block">Ranked feature <select className={control} value={index} onChange={e => select(Number(e.target.value))}>
      {data.rows.map((r,i) => <option key={r.feature} value={i}>{r.feature}</option>)}</select></label>
    <Perturb key={index} row={row} id={id}/>
    <button className={control} disabled={evidence?.loading} onClick={async () => {
      show({loading:true})
      try { show((await apiClient.post(base+'/explain', {sample_id:id})).data) }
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

export default function CausalLab() {
  const { data, error } = useReport('/audit')
  const [sample, choose] = useState('')
  const id = sample || data?.sample_ids[0]
  return <div className="pb-16 space-y-6 text-sm text-surface-200">
    <header><h1 className="text-2xl font-bold text-surface-50">Causal Audit Lab</h1>
      <p className="mt-2 text-teal-800 dark:text-teal-300">Academic research only · No diagnosis, treatment guidance or onset prediction.</p></header>
    {!data ? <p role="status">{error || 'Fitting paired subject-held-out models…'}</p> : <>
      <p>{data.subjects} subjects · {data.samples} visits · Seed {data.seed} · {data.version}</p>
      <Comparison {...data.benchmark}/><Effects {...data}/><Literature/>
      <section className={panel}><h2 className="text-lg font-semibold">04 · Counterfactual simulator</h2>
        <p>Held-out model scores describe hypothetical inputs. Individual effects and calibrated intervals are unavailable.</p>
        <label className="block">Sample <select className={control} value={id} onChange={e => choose(e.target.value)}>
          {data.sample_ids.map(s => <option key={s}>{s}</option>)}</select></label>
        <Sample key={id} id={id}/>
      </section></>}
  </div>
}
