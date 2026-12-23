import React, { useId, useState } from 'react'
import { FlaskConical } from 'lucide-react'
import {
  DEMO_HORIZONS,
  DEMO_INTERVALS,
  DEMO_SCENARIOS,
  simulateResearchTwin,
} from './researchTwinScenario'

const selectClass = 'w-full rounded-lg border border-surface-700 bg-surface-900 p-2 text-sm text-surface-100 focus:ring-2 focus:ring-primary-400'
const cellClass = 'px-3 py-2 text-left'

function VisitRow({ visit, segment }) {
  return (
    <tr className="border-t border-surface-700/60">
      <th scope="row" className={cellClass}>Day {visit.day}</th>
      <td className={cellClass}>{segment}</td>
      <td className={cellClass}>{visit.value ?? 'Missing'}</td>
      <td className={cellClass}>{visit.value === null ? 'Not measured' : visit.method}</td>
    </tr>
  )
}

export default function ResearchTwinLab() {
  const titleId = useId()
  const [scenario, setScenario] = useState('regular')
  const [horizon, setHorizon] = useState(90)
  const [interval, setInterval] = useState(30)
  const result = simulateResearchTwin(scenario, horizon, interval)

  return (
    <section aria-labelledby={titleId} className="card space-y-4 p-4 text-surface-200 sm:p-6">
      <header className="space-y-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-primary-500/10 px-2.5 py-1 text-xs font-semibold text-primary-300">
          <FlaskConical size={14} aria-hidden="true" /> Synthetic research sandbox
        </span>
        <h2 id={titleId} className="text-lg font-bold text-surface-50">Digital twin scenario lab</h2>
        <p className="max-w-3xl text-sm text-surface-300">
          This lab uses a fictional timeline and an arbitrary measurement. Change the follow-up
          cadence to see how missed observations and a change in measurement method affect
          what a researcher can interpret. No participant data, risk estimate, or treatment effect is used.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs font-semibold">
          <span>Demo scenario</span>
          <select className={selectClass} value={scenario} onChange={event => setScenario(event.target.value)}>
            {DEMO_SCENARIOS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold">
          <span>Illustration window</span>
          <select className={selectClass} value={horizon} onChange={event => setHorizon(Number(event.target.value))}>
            {DEMO_HORIZONS.map(days => <option key={days} value={days}>{days} days</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold">
          <span>Scheduled measurement interval</span>
          <select className={selectClass} value={interval} onChange={event => setInterval(Number(event.target.value))}>
            {DEMO_INTERVALS.map(days => <option key={days} value={days}>Every {days} days</option>)}
          </select>
        </label>
      </div>

      <div aria-live="polite" className="space-y-3">
        <dl className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-surface-700 p-3">
            <dt className="text-xs text-surface-300">Scheduled observations recorded</dt>
            <dd className="mt-1 text-lg font-semibold text-surface-50">{result.coverage === null ? 'Not applicable' : `${result.recorded}/${result.visits.length}`}</dd>
          </div>
          <div className="rounded-lg border border-surface-700 p-3">
            <dt className="text-xs text-surface-300">Latest recorded example</dt>
            <dd className="mt-1 text-lg font-semibold text-surface-50">Day {result.lastRecordedDemoDay}</dd>
          </div>
          <div className="rounded-lg border border-surface-700 p-3">
            <dt className="text-xs text-surface-300">Comparable change from demo baseline</dt>
            <dd className="mt-1 text-lg font-semibold text-surface-50">
              {result.latestComparableDelta === null ? 'Not reported' : `${result.latestComparableDelta > 0 ? '+' : ''}${result.latestComparableDelta} units`}
            </dd>
          </div>
        </dl>

        <div className="rounded-lg border border-surface-700 bg-surface-900/60 p-3 text-sm">
          <p className="font-semibold text-surface-100">Data review notes, not health alerts</p>
          {result.flags.length ? (
            <ul className="ml-5 mt-1 list-disc text-surface-300">
              {result.flags.map(flag => <li key={flag}>{flag}</li>)}
            </ul>
          ) : (
            <p className="mt-1 text-surface-300">All scheduled demo measurements were recorded using the same method. The difference describes the example only.</p>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-surface-700">
        <table className="w-full text-sm">
          <caption className="bg-surface-900/60 p-3 text-left font-semibold text-surface-100">
            Fictional history and illustrative follow-up
          </caption>
          <thead className="text-surface-300">
            <tr>
              <th scope="col" className={cellClass}>Demo day</th>
              <th scope="col" className={cellClass}>Segment</th>
              <th scope="col" className={cellClass}>Toy units</th>
              <th scope="col" className={cellClass}>Method</th>
            </tr>
          </thead>
          <tbody>
            {result.history.map(visit => <VisitRow key={visit.day} visit={visit} segment="Fictional history" />)}
            {result.visits.map(visit => <VisitRow key={visit.day} visit={visit} segment="Illustrative follow-up" />)}
          </tbody>
        </table>
      </div>

      <details className="rounded-lg border border-surface-700 p-3 text-sm">
        <summary className="cursor-pointer font-semibold text-surface-100">Why no patient forecast or warning?</summary>
        <p className="mt-2 text-surface-300">
          An observed timeline cannot establish what will happen to a person. Individual forecasts
          would need a separately validated progression model with real transition events, external
          calibration, and uncertainty checks. Patient alerts would also need a reviewed clinical
          workflow and evidence that acting on them is helpful. This demo sends no alerts.
        </p>
      </details>
    </section>
  )
}
