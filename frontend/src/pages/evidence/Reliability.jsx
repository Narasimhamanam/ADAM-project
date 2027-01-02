import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { recorded } from '../../api/queries'
import summary from '../../data/summary.json'
import ReliabilityCurve from '../../components/evidence/ReliabilityCurve'
import Interval from '../../components/ui/Interval'
import Notice from '../../components/ui/Notice'
import Table from '../../components/ui/Table'
import Term from '../../components/ui/Term'
import { featureName, isSpecies } from '../../content/features'
import { number, range, signed } from '../../content/format'

const figure = label => ({ label, number: true })
const spread = value => value ? `${number(value.mean)} ± ${number(value.sd)}` : 'Not recorded'
const MODEL = { xgboost: 'XGBoost', logisticregression: 'Logistic regression' }
const GROUPS = { all_features: 'Everything', microbiome_only: 'Gut bacteria only', clinical_covariates_only: 'Health records only', all_minus_age_cat_and_day: 'Everything except age group and study day' }
const METHOD = {
  always_both: 'Always answers "either"', class_prior: 'Knows only how common Alzheimer\'s is',
  full_forced: 'Full model, one answer forced', full_mondrian: 'Full model, separate limits per label', full_subject: 'Full model, limits per person',
  compact_forced: 'Compact model, one answer forced', compact_mondrian: 'Compact model, separate limits per label', compact_subject: 'Compact model, limits per person',
  clr_full_forced: 'Log-ratio inputs, one answer forced', clr_full_mondrian: 'Log-ratio inputs, separate limits per label', clr_full_subject: 'Log-ratio inputs, limits per person',
}
const METRIC = { AUROC: 'AUROC', AUPRC: 'AUPRC', Brier: 'Brier score', 'Sensitivity at specificity >= 90%': 'Sensitivity at 90% specificity', 'Calibration intercept': 'Calibration intercept', 'Calibration slope': 'Calibration slope' }

/** What log-ratio inputs changed, measured on the same resampled people for both inputs. */
function LogRatio({ nested }) {
  const gain = nested.log_ratio_minus_raw
  const signed = value => (value > 0 ? '+' : '') + number(value)
  const auroc = name => number(nested.models[name].metrics.AUROC.value)
  const sure = ({ ci95: [low, high] }) => low > 0 || high < 0
  return <div id="log-ratio" className="mt-8">
    <h3 className="text-xl">With <Term term="logratio">log-ratio inputs</Term></h3>
    <p className="prose mt-2">Logistic regression went from {auroc('Logistic regression')} to {auroc('Logistic regression, log-ratio')}. Tree models, which do not depend on the scale of each input, barely moved.</p>
    <div className="mt-4"><Table caption="Change with log-ratio inputs, on the same people" columns={['Model', figure('Change in AUROC'), figure('95% range'), figure('Change in Brier score'), 'Clear change?']}
      rows={Object.entries(gain).map(([model, { AUROC, Brier }]) => [model, signed(AUROC.value), range(AUROC.ci95), signed(Brier.value), sure(AUROC) ? 'Yes' : 'No, the range includes 0'])}/></div>
    <p className="mt-3 prose text-sm text-muted">One split seed and {nested.subjects} people. Three models were compared without correcting for that, and the fitted scores are held fixed when people are resampled. Read it as a direction to confirm, not a proven gain.</p>
  </div>
}

function WhyTheyDiffer({ leaky }) {
  const { internal, external, causal, grouped, nested } = summary
  const rows = [
    ['Visits split at random', number(leaky), 'None', 'XGBoost. The same person can be in both the fitting and the testing data.', 'No. It mostly measures recognising people.'],
    ['People split once per run', number(grouped.mean), `± ${number(grouped.sd)} over ${grouped.n} runs`, 'XGBoost, scored visit by visit.', 'Partly. People with many visits count more.'],
    ['People split 30 times, scores averaged', number(internal.auroc), range(internal.ci95), `XGBoost, one score per person, ${internal.participants} people.`, 'Yes. This is the main result.'],
    ['Settings chosen inside each split', number(nested['Random forest'].value), range(nested['Random forest'].ci95), 'Random forest, one average record per person. XGBoost got ' + number(nested.XGBoost.value) + ' here.', 'Yes, for comparing the three models.'],
    ['Medicines kept, then left out', `${number(causal.raw)} and ${number(causal.excluded)}`, 'None recorded', 'XGBoost, scored visit by visit, fitted on about half the people.', 'Only for the difference between the two.'],
    ['A second cohort', number(external.auroc), range(external.ci95), `Bacteria-only logistic regression, ${external.participants} people.`, 'Yes, for bacteria alone.'],
  ]
  return <section id="why" className="section">
    <h2>Why do scores differ?</h2>
    <p>Six evaluations appear on this site. They asked different questions, so their numbers were never meant to match.</p>
    <div className="mt-5"><Table hideCaption caption="Every evaluation, and what it measured" columns={['Evaluation', figure('AUROC'), figure('95% range or spread'), 'What was tested', 'Use it to judge new people?']} rows={rows}/></div>
  </section>
}

export default function Reliability() {
  const { data: report } = useQuery(recorded.rigor)
  const { data: nested } = useQuery(recorded.nested)
  if (!report || !nested) return null
  const { leakage_audit: leak, feature_group_ablation: groups, calibration, conformal, shap_stability: stability, repeated, provenance } = report
  const full = repeated.summary.full_subject
  const [low, high] = full.subject_auc_repeat_averaged_probability.ci95
  const both = conformal.fraction_both_labels_abstain.mean

  return <>
    <div className="page-intro"><h1>How reliable are the models?</h1>
      <p>Good enough to beat guessing on new people from the same nursing homes. Not good enough to rely on for one person, and not shown to work elsewhere.</p></div>

    <section className="sheet" aria-label="Main result">
      <Interval name="AUROC" domain={[.4, 1]} guess={.5} rows={[{ label: 'New people, same cohort', detail: `Full model, ${provenance.n_subjects} participants`, value: full.subject_auc_repeat_averaged_probability.estimate, low, high }]}/>
      <p className="mt-5 prose text-sm text-muted">The <Term term="brier"/>, where lower is better, was {number(full.brier.estimate)} ({range(full.brier.ci95)}). The range comes from resampling people, and keeps the fitted models fixed. <Link className="link" to="/evidence/cohorts">See the test on a second cohort</Link></p>
    </section>

    <WhyTheyDiffer leaky={leak.models.xgboost.auroc_sample_level_cv.mean}/>

    <section className="section"><h2>Counting the same person twice</h2>
      <p>This is called <Term term="leakage">leakage</Term>. Each person&apos;s label never changes. If their visits land in both the fitting and the testing data, a model can score well by recognising the person. Splitting by person removes that advantage.</p>
      <div className="mt-5"><Table hideCaption caption="Effect of splitting by person" columns={['Model', figure('Visits split at random'), figure('People split'), figure('Advantage removed'), figure('People on both sides, per split')]}
        rows={Object.entries(leak.models).map(([model, row]) => [MODEL[model] ?? model, spread(row.auroc_sample_level_cv), spread(row.auroc_subject_grouped_cv), spread(row.auroc_inflation_from_leakage),
          `${row.mean_subjects_shared_between_train_and_test_per_fold.sample_level_cv} and ${row.mean_subjects_shared_between_train_and_test_per_fold.subject_grouped_cv}`])}/></div>
    </section>

    <section className="section"><h2>Which inputs carry the signal</h2>
      <p>XGBoost, with people split. Health records alone do almost as well as everything together.</p>
      <div className="mt-5"><Table hideCaption caption="AUROC by input group" columns={['Inputs', figure('Number of inputs'), figure('AUROC')]} rows={Object.entries(groups.settings).map(([key, row]) => [GROUPS[key] ?? key, row.n_features, spread(row.auroc_subject_grouped_cv)])}/></div>
    </section>

    <section className="section"><h2>Does a score of 70% mean 70%?</h2>
      <p>Not quite. Low scores were too low and high scores too high. Rescaling the scores on held-out people brought the <Term term="ece">average gap</Term> down. This check is called <Term term="calibration">calibration</Term>.</p>
      <div className="split-section">
        <ReliabilityCurve bins={calibration.reliability_bins_raw_last_repeat}/>
        <Table hideCaption caption="Calibration before and after rescaling" columns={['Measure', figure('As produced'), figure('Rescaled')]}
          rows={[['AUROC', 'auroc'], ['Brier score', 'brier'], ['Log loss', 'log_loss'], ['Average gap (ECE)', 'ece_10bin']].map(([name, key]) => [name, spread(calibration.raw_probabilities[key]), spread(calibration.platt_scaled_on_held_out_subjects[key])])}/>
      </div>
    </section>

    <section className="section"><h2>Letting the model say &quot;either&quot;</h2>
      <p><Term term="conformal"/> lets a model answer with both labels when it cannot tell. To be right for 9 people in 10, it had to answer &quot;either&quot; {Math.round(both * 100)}% of the time.</p>
      <div className="mt-5"><Table hideCaption caption="Results when the model may answer either" columns={['Measure', figure('Result')]} rows={[
        ['Target: correct label included', number(conformal.config.target_coverage, 2)], ['Correct label included', spread(conformal.empirical_coverage)],
        ['For people with the control label', spread(conformal.coverage_given_true_class.control)], ["For people with the Alzheimer's label", spread(conformal.coverage_given_true_class.alzheimers)],
        ['Gave one answer', spread(conformal.fraction_singleton_sets)], ['Answered "either"', spread(conformal.fraction_both_labels_abstain)],
      ]}/></div>
      <p className="mt-3 prose text-sm text-muted">{conformal.caveat}</p>
      <details className="more mt-6"><summary>Compare all methods over {repeated.config.seeds} repeats</summary>
        <Table hideCaption caption="Methods compared over repeated splits" columns={['Method', figure('Right at every visit'), figure('95% range'), figure('Gave one answer'), figure("Right, Alzheimer's label")]}
          rows={Object.entries(repeated.summary).map(([key, row]) => [METHOD[key] ?? key, number(row.covered.estimate), range(row.covered.ci95), number(row.singleton.estimate), number(row.coverage_class_1.estimate)])}/>
        <p className="mt-3 text-sm text-muted">Always answering &quot;either&quot; is never wrong and never useful, so read coverage together with how often one answer was given.</p></details>
    </section>

    <section className="section"><h2>Do the explanations stay the same?</h2>
      <p>Only partly. When the model was fitted again on resampled people, two lists of its top {stability.config.top_k} inputs shared about a quarter of their entries (Jaccard {spread(stability.pairwise_jaccard_top_k)}).</p>
      <div className="mt-5"><Table hideCaption caption="Inputs that kept returning to the top" columns={['Input', figure('Times in the top ' + stability.config.top_k), figure('Average push')]}
        rows={stability.consensus_top_features.slice(0, 12).map(row => [<span key="name" className={isSpecies(row.feature) ? 'italic' : undefined}>{featureName(row.feature)}</span>, `${Math.round(row.selection_frequency * stability.config.n_boot_used)} of ${stability.config.n_boot_used}`, number(row.mean_abs_shap)])}/></div>
    </section>

    <section className="section"><h2>Three models compared fairly</h2>
      <p>Each model chose its settings without seeing the people it was tested on. One average record per person, {nested.subjects} people, {nested.outer_folds} outer and {nested.inner_folds} inner splits.</p>
      <div className="sheet mt-5"><Interval name="AUROC" domain={[.3, 1]} guess={.5} rows={Object.entries(nested.models).map(([model, { metrics }]) => ({ label: model === 'Training prevalence' ? 'Baseline, no inputs' : model, value: metrics.AUROC.value, low: metrics.AUROC.ci95[0], high: metrics.AUROC.ci95[1] }))}/></div>
      <details className="more mt-6"><summary>All six measures for each model</summary>
        <Table hideCaption caption="All measures, nested comparison" columns={['Model', 'Measure', figure('Result'), figure('95% range')]}
          rows={Object.entries(nested.models).flatMap(([model, { metrics }]) => Object.entries(metrics).map(([name, value]) => [model, METRIC[name] ?? name, number(value.value), range(value.ci95)]))}/>
        <p className="mt-3 prose text-sm text-muted">The baseline gives everyone in a split the same score, so its calibration values mean nothing, and its AUROC differs from 0.5 only because the splits differ in how common Alzheimer&apos;s is. Ranges: {nested.interval}.</p></details>
      <LogRatio nested={nested}/>
      <div className="mt-6"><Notice tone="unsure" title="The ADAM workflow was not part of this test"><p>{nested['ADAM agent workflow'].replace('Unavailable: no', 'No')}</p></Notice></div>
    </section>

    <section className="section"><h2>Repeat this yourself</h2>
      <p>{provenance.n_samples} samples from {provenance.n_subjects} people, {provenance.n_features.toLocaleString('en-US')} inputs. Advantage removed by splitting people, XGBoost: {signed(leak.models.xgboost.auroc_inflation_from_leakage.mean)}.</p>
      <pre className="raw mt-4">cd backend{'\n'}python -m app.research.rigor</pre>
      <p className="mt-2 text-sm text-muted">Fingerprint of the input table (SHA-256): <span className="break-all">{provenance.design_matrix_sha256}</span></p>
    </section>
  </>
}
