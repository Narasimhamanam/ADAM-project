import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { recorded } from '../../api/queries'
import Interval from '../../components/ui/Interval'
import Notice from '../../components/ui/Notice'
import Table from '../../components/ui/Table'
import { number, range } from '../../content/format'

const figure = label => ({ label, number: true })

export default function Cohorts() {
  const { data } = useQuery(recorded.rigor)
  if (!data) return null
  const test = data.alzbiom, { genus_model: cohort, species_clinical: untested } = data.validation_status
  return <>
    <div className="page-intro"><h1>Does it work on other people?</h1>
      <p>Not so far. A bacteria-only model built on this cohort did no better than guessing in {cohort.cohort}, a separate study of {test.external_records} people.</p></div>
    <section className="sheet" aria-label="Result in the second cohort">
      <Interval name="AUROC" domain={[.4, 1]} guess={.5} rows={[
        { label: cohort.cohort, detail: `${cohort.cases} with Alzheimer's, ${cohort.controls} without`, value: test.auc, low: test.auc_ci95[0], high: test.auc_ci95[1] }]}/>
      <p className="mt-5 prose text-sm text-muted">{cohort.interpretation} The model was fitted on {test.source_subjects} ADAM participants using {test.shared_genera} groups of bacteria found in both studies, then left unchanged. Fitting it again on resampled people gives a range of {range(test.refit_auc_ci95)}.</p>
    </section>
    <section className="section"><h2>Against the simplest possible answers</h2>
      <p>A lower Brier score means better probabilities. The model barely beats giving everyone the same score, and loses to knowing how common Alzheimer&apos;s is in {cohort.cohort}.</p>
      <div className="mt-5"><Table hideCaption caption="Model and baselines in the second cohort" columns={['Method', figure('AUROC'), figure('Brier score')]} rows={[
        ['Bacteria-only model', number(test.auc), number(test.brier, 4)],
        ['Same model, setting chosen by cross-validation', number(test.tuned_auc), number(test.tuned_brier, 4)],
        ['Everyone gets the ADAM average', '0.500', number(test.source_prior_brier, 4)],
        [`Everyone gets the ${cohort.cohort} average`, '0.500', number(test.oracle_brier, 4)],
      ]}/></div>
    </section>
    <section className="section"><h2>What this does not cover</h2>
      <div className="mt-4"><Notice tone="unsure" title="The full model has never been tested outside this cohort"><p>{untested} The second cohort has no matching health records, so the full model cannot be run on it.</p></Notice></div>
    </section>
  </>
}
