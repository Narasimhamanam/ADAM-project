import React from 'react'
import { Link, useNavigate } from 'react-router'
import summary from '../data/summary.json'
import { ParticipantSearch } from '../components/SampleSearch'
import Interval from '../components/ui/Interval'
import Term from '../components/ui/Term'
import { preload } from './index'

const { cohort, internal, external } = summary
const row = (label, detail, { auroc, ci95: [low, high] }) => ({ label, detail, value: auroc, low, high })

export default function Overview() {
  const navigate = useNavigate()
  return <>
    <h1 className="finding">It works within this cohort. It was not shown to work beyond it.</h1>
    <p className="finding-lead">ADAM-1 asks whether gut bacteria and health records can tell nursing-home residents with Alzheimer&apos;s from those without. This is how well its models did on people they had never seen.</p>

    <section className="sheet" aria-label="Main result">
      <Interval name="AUROC" domain={[.4, 1]} guess={.5} rows={[
        row('New people, same cohort', `Full model, ${internal.participants} participants`, internal),
        row('A second cohort', `Bacteria-only model, ${external.participants} people`, external),
      ]}/>
      <p className="mt-6 prose text-sm text-muted"><Term term="auroc"/> is the chance that a person with Alzheimer&apos;s scores higher than a person without. The bar is the <Term term="range"/>. The two rows use different models, because the second cohort has no health records, so read each against the guessing line and not against the other.</p>
    </section>

    <section className="next-steps" aria-label="Where to go next">
      <div>
        <h2>Find a participant</h2>
        <p>{cohort.participants} people, {cohort.visits} visits. {cohort.repeat_participants} came more than once.</p>
        <ParticipantSearch className="mt-3" onChoose={id => navigate(`/patients?participant=${id}`)}/>
      </div>
      <Link to="/evidence/reliability#why" onPointerEnter={() => preload('/evidence/reliability')}>
        <h2>Why do scores differ?</h2>
        <p>This project reports AUROCs from 0.56 to 0.97. See what each one measured, and which to trust.</p>
      </Link>
      <Link to="/assistant" onPointerEnter={() => preload('/assistant')}>
        <h2>Ask the literature</h2>
        <p>AIRA searches published papers and quotes the passages behind each answer.</p>
      </Link>
    </section>
  </>
}
