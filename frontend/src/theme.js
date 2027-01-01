/** Light, dark, or whatever the system uses. index.html applies the same rule before the first paint. */
import { useSyncExternalStore } from 'react'

const KEY = 'adam-theme'
const system = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set()

function saved() {
  try { return localStorage.getItem(KEY) || (localStorage.getItem('adam_theme') === 'dark' ? 'dark' : 'system') } catch { return 'system' }
}

let choice = saved()

function apply() {
  const dark = choice === 'dark' || (choice === 'system' && system.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a1517' : '#f6f8f7')
}

export const theme = {
  choice: () => choice,
  choose(next) {
    choice = next
    try { localStorage.setItem(KEY, next) } catch { /* private browsing: keep it for this visit */ }
    apply()
    listeners.forEach(listener => listener())
  },
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
}

system.addEventListener('change', apply)
apply()

export const useThemeChoice = () => useSyncExternalStore(theme.subscribe, theme.choice)
