import React, { Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import Layout from './components/layout/Layout'
import { useShownLocation } from './hooks/useShownLocation'
import ErrorBoundary from './components/ui/ErrorBoundary'
import { NotFound, PAGES } from './pages'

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
  '/research/longitudinal': '/patients',
  '/evidence': '/evidence/reliability',
  '/rigor': '/evidence/reliability',
  '/performance': '/evidence/reliability',
  '/causal': '/evidence/medicines',
  '/cross-cohort': '/evidence/cohorts',
  '/multimodal-gate': '/evidence/cohorts',
  '/datasets': '/evidence/datasets',
  '/neuroimaging': '/evidence/datasets',
  '/literature': '/assistant',
}

/** The old research page kept its sections in ?tab=. */
function OldResearch() {
  const tab = new URLSearchParams(useLocation().search).get('tab')
  return <Navigate to={tab === 'benchmarks' ? '/evidence/reliability' : '/evidence/datasets'} replace/>
}

function Site() {
  const { pathname } = useLocation()
  return <Layout><ErrorBoundary path={pathname}><Suspense fallback={<div className="min-h-screen" role="status" aria-label="Loading page"/>}>
    <Routes>
      {Object.entries(PAGES).map(([path, Page]) => <Route key={path} path={path} element={<Page/>}/>)}
      {Object.entries(MOVED).map(([old, current]) => <Route key={old} path={old} element={<Navigate to={current} replace/>}/>)}
      <Route path="/research" element={<OldResearch/>}/>
      <Route path="*" element={<NotFound/>}/>
    </Routes>
  </Suspense></ErrorBoundary></Layout>
}

/** Everything below reads the location being shown, which can be a moment behind the address. */
export default function App() {
  return <Routes location={useShownLocation()}><Route path="*" element={<Site/>}/></Routes>
}
