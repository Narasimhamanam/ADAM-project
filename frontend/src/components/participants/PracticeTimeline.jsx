import React, { useState } from 'react'
import { Select } from '../ui/Field'
import Table from '../ui/Table'
import { DEMO_HORIZONS, DEMO_INTERVALS, DEMO_SCENARIOS, simulateResearchTwin } from './practiceTimeline'

const row = part => visit => [`Day ${visit.day}`, part, visit.value ?? 'Missing', visit.value === null ? 'Not measured' : visit.method]

/** A made-up timeline for seeing what missed visits do to a conclusion. No participant data goes in. */
export default function PracticeTimeline() {
  const [scenario, setScenario] = useState('regular')
  const [horizon, setHorizon] = useState(90)
  const [interval, setInterval] = useState(30)
  const result = simulateResearchTwin(scenario, horizon, interval)
  const change = result.latestComparableDelta
  return <section aria-labelledby="practice-title" className="practice">
    <h3 id="practice-title" className="text-xl">Practice with a made-up timeline</h3>
    <p className="prose mt-1 mb-5">Everything here is invented: the person, the days and the units. It shows how missed visits, or a new measuring method, limit what anyone can conclude. It uses no participant data, risk or treatment effect.</p>
    <div className="grid gap-4 sm:grid-cols-3">
      <Select label="What happens" value={scenario} onChange={setScenario} options={DEMO_SCENARIOS.map(({ id, label }) => [id, label])}/>
      <Select label="Follow-up" value={horizon} onChange={value => setHorizon(Number(value))} options={DEMO_HORIZONS.map(days => [days, `${days} days`])}/>
      <Select label="Planned visits" value={interval} onChange={value => setInterval(Number(value))} options={DEMO_INTERVALS.map(days => [days, `Every ${days} days`])}/>
    </div>
    <div aria-live="polite" className="my-6 grid gap-4">
      <dl className="facts">
        <div><dt>Planned visits that happened</dt><dd>{result.coverage === null ? 'None planned' : `${result.recorded} of ${result.visits.length}`}</dd></div>
        <div><dt>Last measured</dt><dd>Day {result.lastRecordedDemoDay}</dd></div>
        <div><dt>Change that can be compared</dt><dd>{change === null ? 'Not reported' : `${change > 0 ? '+' : ''}${change} units`}</dd></div>
      </dl>
      {result.flags.length ? <ul className="grid gap-1">{result.flags.map(flag => <li key={flag}>{flag}</li>)}</ul>
        : <p>Every planned visit happened and used the same method, so the change can be read directly.</p>}
    </div>
    <Table caption="Made-up visits" columns={['Day', 'Part', { label: 'Units', number: true }, 'Method']} rows={[...result.history.map(row('History')), ...result.visits.map(row('Follow-up'))]}/>
    <details className="more mt-4"><summary>Why is there no forecast or warning for real participants?</summary>
      <p className="prose">Past visits cannot show what will happen to a person. A forecast would need a model of progression, tested on people who did develop the disease, in other cohorts, with known error. A warning would also need a reviewed clinical process and proof that acting on it helps. None of that exists here.</p></details>
  </section>
}
