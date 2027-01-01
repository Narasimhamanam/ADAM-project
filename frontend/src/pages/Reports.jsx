import React from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { Printer } from 'lucide-react'
import { queries } from '../api/queries'
import Contributions from '../components/reports/Contributions'
import Downloads from '../components/reports/Downloads'
import { SampleSearch } from '../components/SampleSearch'
import Button from '../components/ui/Button'
import Loaded from '../components/ui/Loaded'
import Notice from '../components/ui/Notice'
import Table from '../components/ui/Table'
import Tag from '../components/ui/Tag'
import { percent, recorded, yesNo } from '../content/format'
import { exposure, MODELS, trust } from '../content/models'

function Report({ id, sample }) {
  const scores = useQueries({ queries: MODELS.map(([model]) => queries.prediction(id, model)) })
  const main = scores[0].data
  const fitted = scores.find(({ data }) => data)?.data.fitted_with_participant
  return <article className="sheet report" aria-labelledby="report-title">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 id="report-title" className="text-2xl">Sample <span className="font-mono">{id}</span></h2>
        <p className="mt-1">Participant <Link className="link" to={`/patients?participant=${sample.study_id}&visit=${id}`}>{sample.study_id ?? 'not recorded'}</Link>, day {recorded(sample.day)}{sample.date_sample && `, collected ${sample.date_sample}`}</p></div>
      <div className="flex flex-wrap gap-3 print:hidden"><Downloads sample={id}/><Button icon={Printer} onClick={() => print()}>Print</Button></div>
    </header>
    <div className="report-columns">
      <section aria-labelledby="scores-title"><h3 id="scores-title" className="text-xl">Scores</h3>
        <p className="mt-1 mb-4">The label recorded in the study is <Tag diagnosis={sample.alzheimers === 1}/></p>
        <Table hideCaption caption="Model scores" stack={false} columns={['Model', { label: 'Score', number: true }, 'Reads as']}
          rows={MODELS.map(([model, name], index) => {
            const { data, isPending, error } = scores[index]
            const score = data?.alzheimers_risk_probability
            return [name, isPending ? '…' : error ? 'Not available' : <strong key="score" className="text-lg">{percent(score, score < .1 || score > .9 ? 1 : 0)}</strong>, data ? score >= .5 ? "Alzheimer's" : 'Control' : '']
          })}/>
        <p className="mt-3 text-sm">No range exists for a single score, so small differences mean little.</p>
        {fitted !== undefined && <div className="mt-5"><Notice tone="unsure" title={fitted ? 'These scores flatter the models' : 'A fair test'}><p>{exposure(fitted)}</p></Notice></div>}
        <h3 className="mt-8 mb-3 text-xl">Recorded at this visit</h3>
        <dl className="facts">
          <div><dt>Age</dt><dd>{recorded(sample.age)}</dd></div>
          <div><dt>Sex</dt><dd>{sample.male === 1 ? 'Male' : sample.male === 0 ? 'Female' : recorded(null)}</dd></div>
          <div><dt>Clinical frailty scale</dt><dd>{recorded(sample.clinical_frailty_scale)}</dd></div>
          <div><dt>Malnutrition indicator</dt><dd>{recorded(sample.malnutrition_indicator_sco)}</dd></div>
          <div><dt>Proton pump inhibitor</dt><dd>{yesNo(sample.ppi)}</dd></div>
          <div><dt>Antibiotics in past 6 months</dt><dd>{yesNo(sample.abx6mo)}</dd></div>
          <div><dt>Hospital stay</dt><dd>{yesNo(sample.hopsn)}</dd></div>
        </dl>
      </section>
      <section aria-labelledby="moved-title"><h3 id="moved-title" className="mb-3 text-xl">What moved the XGBoost score</h3>
        <Loaded query={scores[0]} what="the breakdown" height="26rem">{() => <Contributions features={main.feature_contributions} limit={10}/>}</Loaded></section>
    </div>
    <p className="mt-8 prose text-sm">{trust} Research use only. This is not a diagnosis.</p>
  </article>
}

export default function Reports() {
  const [params, setParams] = useSearchParams()
  const id = params.get('sample')?.trim().toUpperCase() ?? ''
  const sample = useQuery({ ...queries.sample(id), enabled: Boolean(id) })
  const samples = useQuery(queries.samples())
  return <>
    <div className="page-intro print:hidden"><h1>Reports</h1><p>One page for one sample: what was recorded, what three models scored, and what moved the score.</p></div>
    <div className="mb-8 flex flex-wrap items-end gap-3 print:hidden">
      <SampleSearch className="w-80" value={id} onChoose={value => setParams({ sample: value })}/>
      {!id && samples.data && <p className="examples">For example {samples.data.slice(0, 3).map(({ sample_id }) => <Link key={sample_id} className="link font-mono" to={`/reports?sample=${sample_id}`}>{sample_id}</Link>)}</p>}
      {id && sample.data && <Button to={`/assistant?sample=${id}`}>Ask AIRA about this sample</Button>}
    </div>
    {id && (sample.error?.status === 404
      ? <Notice tone="case" role="alert" title={`There is no sample called ${id}`}><p>Check the ID, or search by participant.</p></Notice>
      : <Loaded query={sample} what={`sample ${id}`} height="40rem">{data => <Report key={id} id={id} sample={data}/>}</Loaded>)}
  </>
}
