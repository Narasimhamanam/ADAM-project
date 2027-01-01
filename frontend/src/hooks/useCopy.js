import { useEffect, useRef, useState } from 'react'

/** Copies text and says so for two seconds. state: '', 'copied' or 'failed'. */
export function useCopy() {
  const [state, setState] = useState('')
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])
  async function copy(text) {
    clearTimeout(timer.current)
    try { await navigator.clipboard.writeText(text); setState('copied') } catch { setState('failed') }
    timer.current = setTimeout(() => setState(''), 2000)
  }
  return [state, copy]
}
