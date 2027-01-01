import React, { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { percent, plural, recorded } from '../../content/format'
import Button from '../ui/Button'
import { Select, TextField } from '../ui/Field'
import Notice from '../ui/Notice'
import VisitChart from './VisitChart'
import VisitDetail from './VisitDetail'
import { visitsOf } from './visits'

const MEASURES = {
  score: { name: 'Score', read: visit => visit.score, format: value => percent(value), max: 1, reference: { value: .5, label: 'Cut-off, 50%' } },
  diversity: { name: 'Shannon diversity', read: visit => visit.diversity.shannon_index, format: value => value.toFixed(1) },
  frailty: { name: 'Clinical frailty scale', read: visit => visit.clinical.clinical_frailty_scale, format: value => String(Math.round(value * 10) / 10), max: 9 },
}

function Until({ first, value, onChange }) {
  const [draft, setDraft] = useState(value ?? '')
  const [error, setError] = useState('')
  const apply = event => {
    event.preventDefault()
    const day = Number(draft)
    if (!String(draft).trim() || !Number.isSafeInteger(day)) setError('Enter a whole number of days.')
    else if (day < first) setError(`The first visit was on day ${first}.`)
    else { setError(''); onChange(day) }
  }
  return <details className="more" open={value != null || undefined}><summary>Show the history up to a certain day</summary>
    <form onSubmit={apply} className="flex flex-wrap items-end gap-3">
      <TextField label="Last day to include" inputMode="numeric" className="w-44" value={draft} onChange={setDraft} error={error}/>
      <Button type="submit">Apply</Button>
      {value != null && <Button variant="quiet" onClick={() => { setDraft(''); onChange(null) }}>Show every visit</Button>}
    </form>
  </details>
}

export default function Visits({ history }) {
  const [params, setParams] = useSearchParams()
  const measure = Object.hasOwn(MEASURES, params.get('measure') ?? '') ? params.get('measure') : 'score'
  const setMeasure = value => setParams(current => { const next = new URLSearchParams(current); if (value === 'score') next.delete('measure'); else next.set('measure', value); return next }, { replace: true })
  const visits = visitsOf(history)
  const visit = visits.find(({ id }) => id === params.get('visit')) ?? visits.at(-1)
  const link = id => { const next = new URLSearchParams(params); next.set('visit', id); return `?${next}` }
  const change = (name, value) => setParams(current => { const next = new URLSearchParams(current); next.delete('visit'); if (value == null) next.delete(name); else next.set(name, value); return next })

  const { name, read, format, max, reference } = MEASURES[measure]
  const points = visits.map(item => ({ id: item.id, x: item.day, y: read(item) })).filter(({ y }) => Number.isFinite(y))
  const hidden = history.history?.later_samples_excluded ?? 0
  const gap = history.history?.longest_gap_days

  return <div className="visits">
    <div className="visits-overview">
      {visits.length > 1 && <>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <Select label="Show over time" className="w-56" value={measure} onChange={setMeasure} options={Object.entries(MEASURES).map(([key, item]) => [key, item.name])}/>
        </div>
        {points.length > 1 ? <VisitChart label={name} {...{ points, format, max, reference }} selected={visit.id} onSelect={id => setParams(current => { const next = new URLSearchParams(current); next.set('visit', id); return next }, { replace: true })}/>
          : <p className="py-6 text-muted">{name} was recorded at fewer than two visits, so there is nothing to draw.</p>}
      </>}
      <p className="visit-heads" aria-hidden="true"><span>Visit</span><span>Sample</span><span>Score</span><span>Diversity</span></p>
      <ol className="visit-list" aria-label="Visits">
        {visits.map(({ id, day, score, diversity }) => <li key={id}>
          <Link to={link(id)} replace preventScrollReset aria-current={id === visit.id ? 'true' : undefined}>
            <strong>Day {day}</strong><span className="font-mono text-sm">{id}</span>
            <span><span className="sr-only">Score </span>{percent(score, 1)}</span>
            <span className="visit-extra"><span className="sr-only">Shannon diversity </span>{recorded(diversity.shannon_index, 2)}</span>
          </Link></li>)}
      </ol>
      <p className="text-sm text-muted">{gap ? `Longest gap between visits: ${gap} days. ` : ''}A gap means no sample was taken. It does not mean nothing changed.</p>
      {hidden > 0 && <p className="mt-2 font-semibold" role="status">{plural(hidden, 'later visit is', 'later visits are')} hidden.</p>}
      {history.horizon_warning && <Notice tone="unsure" title="Nothing was recorded that late"><p>{history.horizon_warning}</p></Notice>}
      {(visits.length > 1 || hidden > 0) && <div className="mt-4"><Until key={params.get('until')} first={history.baseline_day} value={params.get('until')} onChange={day => change('until', day)}/></div>}
    </div>
    <VisitDetail participant={history.subject_id} visit={visit} taxaTotal={history.history?.microbiome_taxa_total}
      earlier={visits.filter(({ day }) => day < visit.day)}/>
  </div>
}
