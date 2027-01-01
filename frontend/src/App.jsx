import React, { Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import Layout from './components/layout/Layout'
import ErrorBoundary from './components/ui/ErrorBoundary'
import {
  Analyze, CausalLab, LongitudinalTrajectory, Overview, PatientExplorer, ReportsEvidence,
  ResearchAssistant, ResearchValidation, RigorSuite, Settings,
} from './pages'

// Addresses from earlier versions. Links in papers, reports and bookmarks keep working.
const MOVED = {
  '/': '/overview',
  '/dashboard': '/overview',
  '/ml': '/analyze',
  '/models': '/analyze',
  '/shap': '/analyze',
  '/workflow': '/analyze',
  '/agents': '/analyze',
  '/alzheimer': '/patients',
  '/trajectory': '/patients',
  '/digital-twin': '/patients',
  '/datasets': '/research',
  '/cross-cohort': '/research',
  '/performance': '/research',
  '/neuroimaging': '/research',
  '/multimodal-gate': '/research',
  '/literature': '/reports',
  '*': '/overview',
}

export default function App() {
  return <Layout><ErrorBoundary><Suspense fallback={<div className="min-h-screen" role="status" aria-label="Loading page"/>}>
    <Routes>
      <Route path="/overview" element={<Overview/>}/>
      <Route path="/analyze" element={<Analyze/>}/>
      <Route path="/patients" element={<PatientExplorer/>}/>
      <Route path="/research/longitudinal" element={<LongitudinalTrajectory/>}/>
      <Route path="/assistant" element={<ResearchAssistant/>}/>
      <Route path="/research" element={<ResearchValidation/>}/>
      <Route path="/reports" element={<ReportsEvidence/>}/>
      <Route path="/rigor" element={<RigorSuite/>}/>
      <Route path="/causal" element={<CausalLab/>}/>
      <Route path="/settings" element={<Settings/>}/>
      {Object.entries(MOVED).map(([old, current]) => <Route key={old} path={old} element={<Navigate to={current} replace/>}/>)}
    </Routes>
  </Suspense></ErrorBoundary></Layout>
}
