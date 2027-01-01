import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { recorded } from '../../api/queries'
import { Simulator } from '../../components/participants/WhatIf'
import { SampleSearch } from '../../components/SampleSearch'
import Interval from '../../components/ui/Interval'
import Notice from '../../components/ui/Notice'
import Table from '../../components/ui/Table'
import Tag from '../../components/ui/Tag'
import Term from '../../components/ui/Term'
import { featureName, isSpecies } from '../../content/features'
import { number, range, signed } from '../../content/format'

const figure = label => ({ label, number: true })
const MEASURES = [['roc_auc', 'AUROC'], ['f1', 'F1'], ['subject_simultaneous_coverage', 'Right at every visit of a person'], ['singleton_rate', 'Gave one answer'], ['singleton_error_rate', 'Wrong when it gave one answer']]
const GROUP = { proxy: 'Medicines', core: 'Health', taxon: 'Bacteria' }
const reading = row => row.tag !== 'Medication-Proxy' ? VERDICT[row.tag] ?? row.tag : row.p_holm < .05 ? 'Survives correction' : 'Does not survive correction'
const VERDICT = {
  'Nominal-Association': 'Does not survive correction', 'Confounder-Attenuated': 'Shrinks after adjusting', Inconclusive: 'Unclear',
  'Holm-Significant-Association': 'Survives correction',
}

export default function Medicines() {
  const { data } = useQuery(recorded.causal)
  const [params, setParams] = useSearchParams()
  const sample = params.get('sample')?.toUpperCase() ?? ''
  if (!data) return null
  const { raw, excluded } = data.benchmark
  const surviving = data.effects.filter(row => row.p_holm < .05)
  return <>
    <div className="page-intro"><h1>Do medicines explain the result?</h1>
      <p>Medicines differ between people with and without Alzheimer&apos;s, so a model could be reading prescriptions. Leaving them out changed the AUROC from {number(raw.roc_auc)} to {number(excluded.roc_auc)}, so medicines alone do not explain the score.</p></div>

    <section className="section"><h2>With and without medicines</h2>
      <p>{data.subjects} people, {data.samples} visits, split by person. Leaving out medicines and close stand-ins took the inputs from {raw.predictors.toLocaleString('en-US')} to {excluded.predictors}.</p>
      <div className="mt-5"><Table hideCaption caption="Results with and without medicines" columns={['Measure', figure('All inputs'), figure('Medicines left out'), figure('Change')]}
        rows={MEASURES.map(([key, name]) => [name, number(raw[key]), number(excluded[key]), signed(excluded[key] - raw[key])])}/></div>
      <p className="mt-3 text-sm text-muted">No ranges were recorded for these values, so treat small changes as no change.</p>
    </section>

    <section className="section"><h2>Which links hold up after adjusting for health</h2>
      <p>Each row compares people above and below the middle value of one input, adjusted for age group, sex, hospital stay, frailty and malnutrition. {surviving.length === 1 ? `Only one of ${data.effects.length} survives correction for testing many inputs at once: ${featureName(surviving[0].feature)}.` : `${surviving.length} of ${data.effects.length} survive correction for testing many inputs at once.`}</p>
      <div className="mt-5"><Table hideCaption caption="Adjusted difference in how common Alzheimer's is" columns={['Input', 'Kind', figure('Adjusted difference'), figure('95% range'), figure('Corrected p'), figure('E-value'), 'Reading']}
        rows={data.effects.map(row => [<span key="name" className={isSpecies(row.feature) ? 'italic' : undefined}>{featureName(row.feature)}</span>, GROUP[row.group] ?? row.group, signed(row.ate), range(row.ci), number(row.p_holm), number(row.e_value, 2),
          <Tag key="tag" tone={row.p_holm < .05 ? 'brand' : 'unsure'}>{reading(row)}</Tag>])}/></div>
      <p className="mt-3 text-sm text-muted">What is a <Term term="correction">corrected p</Term>, or an <Term term="evalue"/>?</p>
      <details className="more mt-4"><summary>How this was calculated</summary><p className="prose">{data.method}</p></details>
      <div className="mt-6"><Notice tone="unsure" title="A link is not a cause"><p>These are differences between groups of people at one moment. They cannot say what would happen to anyone who starts or stops a medicine.</p></Notice></div>
    </section>

    <section className="section"><h2>Size of each link, with its range</h2>
      <p>Zero means no difference. Ranges that cross zero are hatched. These ranges are not corrected for testing many inputs.</p>
      <div className="sheet mt-5"><Interval name="Adjusted difference" domain={[-.6, .6]} guess={0} guessLabel="0, no difference" digits={2}
        rows={data.effects.map(row => ({ label: featureName(row.feature), detail: GROUP[row.group], value: row.ate, low: row.ci[0], high: row.ci[1] }))}/></div>
    </section>

    <section className="section"><h2>Change one value for a real sample</h2>
      <p>Choose a sample, change one input, and see how the two models respond. This describes the models, not the person.</p>
      <SampleSearch className="my-6 max-w-sm" value={sample} onChoose={value => setParams({ sample: value }, { replace: true })}/>
      {sample && <Simulator key={sample} sample={sample}/>}
    </section>
  </>
}
