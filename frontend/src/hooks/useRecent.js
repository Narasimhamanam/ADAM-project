/** The last five participants opened in this browser. Nothing is sent anywhere. */
import { useSyncExternalStore } from 'react'

const KEY = 'adam-recent', KEPT = 5
const listeners = new Set()
const none = []
let raw, list = none

function read() {
  let saved = null
  try { saved = localStorage.getItem(KEY) } catch { /* storage is blocked */ }
  if (saved === raw) return list
  raw = saved
  try {
    const ids = JSON.parse(saved)
    list = Array.isArray(ids) ? ids.filter(id => typeof id === 'string').slice(0, KEPT) : none
  } catch { list = none }
  return list
}
function write(ids) {
  try { if (ids.length) localStorage.setItem(KEY, JSON.stringify(ids)); else localStorage.removeItem(KEY) } catch { /* storage is blocked */ }
  listeners.forEach(listener => listener())
}

export const recent = {
  add: id => { if (read()[0] !== id) write([id, ...read().filter(other => other !== id)].slice(0, KEPT)) },
  clear: () => write([]),
}
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener) }
export const useRecent = () => useSyncExternalStore(subscribe, read)
