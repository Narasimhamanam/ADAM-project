import { useState, useEffect } from 'react'
import { apiClient } from '../api/client'

export const base = '/research/causal'
export const fmt = n => Number.isFinite(n) ? n.toFixed(4) : '—'
export const delta = n => (n > 0 ? '+' : '') + fmt(n)
export const control = 'p-2 rounded-lg border border-surface-600 bg-surface-900 text-surface-50 max-w-full'

export function useReport(path) {
  const [state, set] = useState({})
  useEffect(() => {
    let current = true
    apiClient.get(base + path, { timeout:120000 }).then(r => {
      if (current) set({ data:r.data })
    }).catch(e => { if (current) set({ error:e.message }) })
    return () => { current = false }
  }, [path])
  return state
}
