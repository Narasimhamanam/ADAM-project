import React, { useId, useState } from 'react'
import HeldOutSimulator from './HeldOutSimulator'
import { control } from './causalReport'

/** Change one recorded value for a real visit and see how the held-out models respond. */
export default function ParticipantSimulation({ subjectId, visits }) {
  const titleId = useId()
  const samples = visits.filter(v => v.sample_id)
  const [chosen, choose] = useState('')
  const id = chosen || samples.at(-1)?.sample_id
  if (!id) return null
  return <div role="region" aria-labelledby={titleId} className="card p-5 space-y-4 text-sm text-surface-200">
    <h2 id={titleId} className="text-lg font-bold text-surface-50">What-if simulation for {subjectId}</h2>
    <p>Change one recorded value and see how two models score the result. Neither model saw this participant.
      They were fitted on fewer participants than the timeline model, so scores differ.
      This shows model behaviour, not what would happen to the person.</p>
    <label className="block">Visit <select className={control} value={id} onChange={e => choose(e.target.value)}>
      {samples.map(v => <option key={v.sample_id} value={v.sample_id}>Day {v.study_day} · {v.sample_id}</option>)}</select></label>
    <HeldOutSimulator key={id} id={id}/>
  </div>
}
