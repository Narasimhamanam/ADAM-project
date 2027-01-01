export const base = '/research/causal'
export const fmt = n => Number.isFinite(n) ? n.toFixed(4) : '—'
export const delta = n => (n > 0 ? '+' : '') + fmt(n)
export const control = 'p-2 rounded-lg border border-surface-600 bg-surface-900 text-surface-50 max-w-full'
