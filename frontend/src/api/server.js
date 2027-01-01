/**
 * Whether the API server is answering. The free server sleeps after 15 quiet minutes and takes about
 * a minute to wake, so "slow" and "broken" need different words on screen.
 *
 *   ready    answering, or not asked yet
 *   waking   asked, and no reply so far
 *   down     gave up after repeated attempts
 */
const SLEEPS_AFTER_MS = 14 * 60_000
const listeners = new Set()
let status = 'ready'
let lastAnswer = -Infinity

function set(next) {
  if (next === status) return
  status = next
  listeners.forEach(listener => listener())
}

export const server = {
  get: () => status,
  subscribe(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  answered() { lastAnswer = Date.now(); set('ready') },
  /** A slow reply means sleep only if nothing has answered lately. */
  slow() { if (Date.now() - lastAnswer > SLEEPS_AFTER_MS) set(status === 'down' ? 'down' : 'waking') },
  unreachable() { if (status !== 'down') set('waking') },
  gaveUp() { set('down') },
  reset() { lastAnswer = -Infinity; set('ready') },
}
