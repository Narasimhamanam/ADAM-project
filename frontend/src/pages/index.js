/**
 * Every page, loaded when it is first opened.
 *
 * A page waits for the recorded results it shows, so it appears complete instead of growing line by
 * line. preload() does the same work early, when someone points at a link.
 */
import { lazy } from 'react'
import { queryClient } from '../api/queryClient'
import { recorded } from '../api/queries'

function page(load, ...needs) {
  const ready = () => Promise.all([load(), ...needs.map(query => queryClient.ensureQueryData(query))]).then(([module]) => module)
  return Object.assign(lazy(ready), { preload: () => { ready().catch(() => {}) } })
}

export const Overview = page(() => import('./Overview'), recorded.rigor, recorded.datasets)
export const Analyze = page(() => import('./Analyze'), recorded.datasets)
export const PatientExplorer = page(() => import('./PatientExplorer'))
export const LongitudinalTrajectory = page(() => import('./LongitudinalTrajectory'), recorded.followup)
export const ResearchValidation = page(() => import('./ResearchValidation'), recorded.datasets, recorded.integrity, recorded.rigor, recorded.nested)
export const ReportsEvidence = page(() => import('./ReportsEvidence'), recorded.rigor)
export const CausalLab = page(() => import('./CausalLab'), recorded.causal, recorded.literature)
export const RigorSuite = page(() => import('./RigorSuite'), recorded.rigor)
export const ResearchAssistant = page(() => import('./ResearchAssistant'))
export const Settings = page(() => import('./Settings'))

const BY_PATH = {
  '/overview': Overview, '/analyze': Analyze, '/patients': PatientExplorer, '/assistant': ResearchAssistant,
  '/research': ResearchValidation, '/reports': ReportsEvidence, '/causal': CausalLab, '/rigor': RigorSuite, '/settings': Settings,
}

export const preload = path => BY_PATH[path]?.preload()
