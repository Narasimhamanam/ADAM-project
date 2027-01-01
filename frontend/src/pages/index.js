/**
 * Every page, loaded when it is first opened.
 *
 * A page waits for the recorded results it shows, so it appears complete instead of growing line by
 * line. preload() does the same work early, when someone points at a link.
 */
import { createElement, lazy, useState } from 'react'
import { queryClient } from '../api/queryClient'
import { recorded } from '../api/queries'

function page(load, ...needs) {
  let Loaded, loading
  const ready = () => loading ??= Promise.all([load(), ...needs.map(query => queryClient.ensureQueryData(query))])
    .then(([module]) => { Loaded = module.default; return module }, error => { loading = undefined; throw error })
  const Waiting = lazy(ready)
  // A page that is already here is drawn in one step, without passing through the loading state.
  const Page = () => { const [Shown] = useState(() => Loaded ?? Waiting); return createElement(Shown) }
  return Object.assign(Page, { ready })
}

/** address → page */
export const PAGES = {
  '/overview': page(() => import('./Overview')),
  '/patients': page(() => import('./Participants')),
  '/patients/compare': page(() => import('./Compare')),
  '/analyze': page(() => import('./Analyze')),
  '/reports': page(() => import('./Reports')),
  '/evidence/reliability': page(() => import('./evidence/Reliability'), recorded.rigor, recorded.nested),
  '/evidence/medicines': page(() => import('./evidence/Medicines'), recorded.causal),
  '/evidence/published': page(() => import('./evidence/Published'), recorded.literature),
  '/evidence/cohorts': page(() => import('./evidence/Cohorts'), recorded.rigor),
  '/evidence/datasets': page(() => import('./evidence/Datasets'), recorded.datasets, recorded.integrity),
  '/assistant': page(() => import('./Assistant')),
  '/glossary': page(() => import('./Glossary')),
  '/settings': page(() => import('./Settings')),
}
export const NotFound = page(() => import('./NotFound'))

export const preload = path => { PAGES[path]?.ready().catch(() => {}) }
