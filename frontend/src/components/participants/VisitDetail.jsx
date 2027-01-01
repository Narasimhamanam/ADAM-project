import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queries } from '../../api/queries'
import { MISSING, percent, recorded, signed, yesNo } from '../../content/format'
import Contributions from '../reports/Contributions'
import Downloads from '../reports/Downloads'
import Button from '../ui/Button'
import { Select } from '../ui/Field'
import Table from '../ui/Table'
import Term from '../ui/Term'
import { changeBetween, CLINICAL, YES_NO } from './visits'

function Changes({ visit, earlier }) {
  const [chosen, choose] = useState('')
  const before = earlier.find(({ id }) => id === chosen) ?? earlier.at(-1)
  if (!before) return null
  const show = (key, value) => YES_NO.has(key) ? yesNo(value) : recorded(value)
  const rows = CLINICAL.map(([key, name]) => {
    const change = changeBetween(before.clinical[key], visit.clinical[key])
    return [name, show(key, before.clinical[key]), show(key, visit.clinical[key]),
      change === null ? 'Not comparable' : change === 0 ? 'No change' : YES_NO.has(key) ? 'Changed' : signed(change, Number.isInteger(change) ? 0 : 1)]
  })
  const change = changeBetween(before.diversity.shannon_index, visit.diversity.shannon_index)
  rows.push(['Shannon diversity', recorded(before.diversity.shannon_index, 2), recorded(visit.diversity.shannon_index, 2), change === null ? 'Not comparable' : signed(change, 2)])
  return <div>
    {earlier.length > 1 && <Select label="Compare with" className="mb-4 max-w-xs" value={before.id} onChange={choose}
      options={earlier.map(({ id, day }) => [id, `Day ${day}, sample ${id}`])}/>}
    <Table caption={`Changes since day ${before.day}`} columns={['Measure', { label: `Day ${before.day}`, number: true }, { label: `Day ${visit.day}`, number: true }, { label: 'Change', number: true }]} rows={rows}/>
    <p className="mt-3 text-sm text-muted">These are differences between recorded values. They are not a diagnosis, a cause or a warning.</p>
  </div>
}

function Literature({ participant, sample }) {
  const [asked, ask] = useState(false)
  const { data, error, isFetching } = useQuery({ ...queries.visitLiterature(participant, sample), enabled: asked })
  return <div>
    {!data && <Button onClick={() => ask(true)} busy={isFetching && 'Searching…'}>Find papers on the same findings</Button>}
    {error && <p className="field-error mt-2" role="alert">{error.message}</p>}
    {data && <div role="status">
      <p>{data.index_status !== 'available' ? 'The saved paper index is not available on this server.' : data.articles.length ? 'These papers are about groups of people. They do not confirm anything about this participant.' : 'No matching passage was found.'}</p>
      <ul className="mt-3 grid gap-4">{data.articles.map((article, index) => <li key={index}>
        {/^\d+$/.test(article.pmid ?? '') ? <a className="link font-semibold" href={`https://pubmed.ncbi.nlm.nih.gov/${article.pmid}/`} target="_blank" rel="noreferrer">{article.title}</a> : <strong>{article.title}</strong>}
        <p className="text-sm text-muted">{[article.authors, article.journal, article.year].filter(Boolean).join(', ')}</p>
        <p>{article.claim || article.snippet || article.abstract}</p></li>)}</ul>
    </div>}
  </div>
}

/** Everything recorded at one visit, and what moved the score. */
export default function VisitDetail({ participant, visit, earlier, taxaTotal }) {
  return <section className="visit-detail" aria-labelledby="visit-title">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h3 id="visit-title" className="text-xl">Day {visit.day}, sample <span className="font-mono">{visit.id}</span></h3>
        <p className="text-sm text-muted">{visit.date ? `Collected ${visit.date}. ` : 'Collection date not recorded. '}
          {visit.taxaRecorded != null && `${visit.taxaRecorded} of ${taxaTotal} species measured.`}</p></div>
      <Downloads sample={visit.id}/>
    </header>
    <dl className="facts mt-5">
      <div><dt>Score</dt><dd className="text-figure">{percent(visit.score, 1)}</dd></div>
      <div><dt><Term term="shannon"/></dt><dd className="text-figure">{recorded(visit.diversity.shannon_index, 2)}</dd></div>
      <div><dt><Term term="frailty"/></dt><dd className={visit.clinical.clinical_frailty_scale == null ? '' : 'text-figure'}>{visit.clinical.clinical_frailty_scale ?? MISSING}</dd></div>
    </dl>
    <p className="mt-3 prose text-sm text-muted">This model never saw this participant. Its score is not calibrated, and no range exists for a single score.</p>

    <h4 className="mt-8 mb-3 font-semibold">What moved this score</h4>
    <Contributions features={visit.features}/>
    {earlier.length > 0 && <div className="mt-8"><Changes key={visit.id} visit={visit} earlier={earlier}/></div>}
    <div className="mt-8 flex flex-wrap items-start gap-3">
      <Button to={`/reports?sample=${visit.id}`}>Open the full report</Button>
      <Button to={`/assistant?sample=${visit.id}`}>Ask AIRA about this sample</Button>
      <Literature key={visit.id} participant={participant} sample={visit.id}/>
    </div>
  </section>
}
