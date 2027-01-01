import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { request } from '../api/http'
import { queries } from '../api/queries'
import Contributions from '../components/reports/Contributions'
import { SampleSearch } from '../components/SampleSearch'
import Button from '../components/ui/Button'
import { Check, Select, TextField } from '../components/ui/Field'
import Notice from '../components/ui/Notice'
import Tag from '../components/ui/Tag'
import { percent } from '../content/format'
import { exposure, MODELS, trust } from '../content/models'

const CHOICES = [['adam_workflow', 'ADAM workflow (score, summary and papers)'], ...MODELS]

// How the server breaks a score down depends on the model (backend/app/ml/shap_engine.py).
const METHODS = { randomforest: 'TreeSHAP contributions in probability', logisticregression: 'coefficient contributions in log odds' }

/** Runs the workflow or one model, and returns the parts the page shows. */
async function analyze(client, { sample, model, papers }) {
  if (model === 'adam_workflow') {
    const reply = await request('/ml/workflow/execute', { body: { sample_id: sample }, timeout: 120_000 })
    const score = reply.computational_agent?.ml_prediction?.probability
    if (!Number.isFinite(score)) throw new Error('The workflow finished without a score.')
    return { score, features: reply.computational_agent.shap_explanation?.all_contributions, fitted: reply.fitted_with_participant,
      decision: reply.final_result?.adam_prediction, template: reply.final_result?.is_fallback || reply.summarization_agent?.is_fallback,
      summary: reply.summarization_agent?.summary_text, papers: papers ? reply.summarization_agent?.citations ?? [] : null, reply }
  }
  const reply = await client.fetchQuery(queries.prediction(sample, model))
  const words = reply.feature_contributions.slice(0, 3).map(({ feature }) => feature).join(' ')
  // Papers are extra. If that search fails, the score still stands.
  const found = papers && words ? await request(`/ai/literature/search?q=${encodeURIComponent(words)}&top_k=3`).then(({ articles }) => articles ?? [], () => null) : null
  return { score: reply.alzheimers_risk_probability, features: reply.feature_contributions, fitted: reply.fitted_with_participant, papers: found, reply }
}

function Papers({ papers }) {
  return <section><h3 className="text-xl">Related papers</h3>
    {papers.length ? <ul className="mt-3 grid gap-4">{papers.slice(0, 3).map((paper, index) => {
      const address = paper.doi ? `https://doi.org/${paper.doi}` : /^\d+$/.test(paper.pmid ?? '') ? `https://pubmed.ncbi.nlm.nih.gov/${paper.pmid}/` : null
      return <li key={index}>{address ? <a className="link font-semibold" href={address} target="_blank" rel="noreferrer">{paper.title}</a> : <strong>{paper.title}</strong>}
        <p className="mt-1">{paper.abstract || paper.snippet || paper.excerpt}</p></li>
    })}</ul> : <p className="mt-2">No paper matched what moved this score.</p>}
  </section>
}

function Result({ run, known }) {
  const { sample, model, threshold, breakdown } = run.variables
  const { score, features, fitted, decision, template, summary, papers, reply } = run.data
  const reading = Number(score >= threshold)
  const name = CHOICES.find(([value]) => value === model)[1]
  const save = { sample, model, threshold, score, reads_as: reading ? "Alzheimer's" : 'Control', recorded_label: known, fitted_with_participant: fitted, saved: new Date(run.submittedAt).toISOString(), reply }
  return <div className="grid gap-8">
    <header><p>{name}, sample <span className="font-mono">{sample}</span></p>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2"><strong className="text-figure">{percent(score, score < .1 || score > .9 ? 1 : 0)}</strong>
        <p>reads as <strong>{reading ? "Alzheimer's" : 'Control'}</strong> at a cut-off of {percent(threshold)}</p></div>
      {known != null && <p className="mt-2">The label recorded in the study is <Tag diagnosis={known === 1}/> {known === reading ? 'The model agrees.' : 'The model disagrees.'}</p>}
      {decision && <p className="mt-2">The workflow&apos;s own conclusion: {decision}.</p>}
    </header>
    <Notice tone="unsure" title={fitted ? 'This score flatters the model' : fitted === false ? 'A fair test' : 'How far to trust this'}><p>{exposure(fitted)} {trust}</p></Notice>
    {breakdown && <section><h3 className="mb-3 text-xl">What moved this score</h3>
      <Contributions features={features} method={METHODS[model]}/></section>}
    {summary && <section><h3 className="text-xl">Summary</h3>
      {template && <p className="mt-1 text-sm text-muted">No language model was used. This text comes from a fixed template filled with the recorded values.</p>}
      <p className="prose mt-2 whitespace-pre-line">{summary}</p></section>}
    {papers && <Papers papers={papers}/>}
    <div className="flex flex-wrap gap-3 print:hidden">
      <Button to={`/reports?sample=${sample}`}>Open the full report</Button>
      <Button onClick={() => print()}>Print</Button>
      <a className="btn" data-variant="secondary" download={`adam-run-${sample}.json`} href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(save, null, 2))}`}>Save as JSON</a>
    </div>
    <details className="more print:hidden"><summary>The server&apos;s full reply</summary><pre className="raw" tabIndex={0} aria-label="The server's full reply">{JSON.stringify(reply, null, 2)}</pre></details>
  </div>
}

export default function Analyze() {
  const [params, setParams] = useSearchParams()
  const client = useQueryClient()
  const sample = params.get('sample')?.toUpperCase() ?? ''
  const model = CHOICES.some(([value]) => value === params.get('model')) ? params.get('model') : 'adam_workflow'
  const [threshold, setThreshold] = useState('0.5')
  const [breakdown, setBreakdown] = useState(true)
  const [papers, setPapers] = useState(true)
  const { data: samples } = useQuery(queries.samples())
  const run = useMutation({ mutationFn: options => analyze(client, options) })

  const cutoff = Number(threshold)
  const wrong = !(cutoff >= .1 && cutoff <= .9)
  // A result belongs to the settings it was made with, so changing one clears it.
  const change = action => value => { run.reset(); action(value) }
  const set = name => change(value => setParams(current => { const next = new URLSearchParams(current); next.set(name, value); return next }, { replace: true }))
  const known = samples?.find(({ sample_id }) => sample_id === run.variables?.sample)?.alzheimers

  return <>
    <div className="page-intro print:hidden"><h1>Run a model</h1><p>Score any sample from the cohort again, and see what moved the score.</p></div>
    <div className="run">
      <form className="run-settings" aria-label="Settings" onSubmit={event => { event.preventDefault(); if (sample && !wrong && !run.isPending) run.mutate({ sample, model, threshold: cutoff, breakdown, papers }) }}>
        <SampleSearch value={sample} onChoose={set('sample')} hint="All 335 samples of the ADAM-1 cohort"/>
        <Select label="Model" value={model} onChange={set('model')} options={CHOICES}/>
        <TextField label="Cut-off for reading a score as Alzheimer's" inputMode="decimal" value={threshold} onChange={change(setThreshold)}
          hint="Between 0.1 and 0.9. The studies here use 0.5." error={wrong ? 'Enter a number from 0.1 to 0.9.' : ''}/>
        <div className="grid"><Check label="Show what moved the score" checked={breakdown} onChange={change(setBreakdown)}/>
          <Check label="Look for related papers" checked={papers} onChange={change(setPapers)}/></div>
        <Button type="submit" variant="primary" busy={run.isPending && 'Running…'} disabled={!sample || wrong}>Run</Button>
      </form>
      <section className="sheet" role="region" aria-label="Result" aria-live="polite" aria-busy={run.isPending}>
        {run.isPending ? <div className="placeholder" style={{ minHeight: '16rem' }}><span>Scoring sample {run.variables.sample}…</span></div>
          : run.error ? <Notice tone="case" role="alert" title="The run did not finish"><p>{run.error.message}</p></Notice>
            : run.data ? <Result run={run} known={known}/>
              : <p>{sample ? 'Press Run to score this sample.' : 'Choose a sample to start.'} Results appear here. <Link className="link" to="/evidence/reliability">How good are these models?</Link></p>}
      </section>
    </div>
  </>
}
