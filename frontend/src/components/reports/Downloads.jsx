import React, { useRef, useState } from 'react'
import { Check, Download } from 'lucide-react'
import { send } from '../../api/http'
import Button from '../ui/Button'

/** Saves one sample's report. state: '', 'pdf', 'json' while working, or 'saved'. */
export function useDownload(sample) {
  const [state, setState] = useState('')
  const [error, setError] = useState('')
  async function download(format) {
    if (state === 'pdf' || state === 'json') return
    setState(format)
    setError('')
    try {
      const response = await send(`/reports/${encodeURIComponent(sample)}?format=${format}`, { timeout: 120_000 })
      const url = URL.createObjectURL(await response.blob())
      const name = response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? `ADAM_report_${sample}.${format}`
      Object.assign(document.createElement('a'), { href: url, download: name }).click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
      setState('saved')
      setTimeout(() => setState(current => current === 'saved' ? '' : current), 2_000)
    } catch (problem) {
      setState('')
      setError(`The download did not finish. ${problem.message}`)
    }
  }
  return { state, error, download }
}

/** Both formats in one menu. */
export default function Downloads({ sample }) {
  const menu = useRef(null)
  const { state, error, download } = useDownload(sample)
  const pick = format => { menu.current.open = false; menu.current.firstElementChild.focus(); download(format) }
  const working = state === 'pdf' || state === 'json'
  return <div className="print:hidden">
    <details className="menu" ref={menu} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false }}
      onKeyDown={event => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.firstElementChild.focus() } }}>
      <summary className="btn" data-variant="secondary">{state === 'saved' ? <Check size={18} aria-hidden="true"/> : <Download size={18} aria-hidden="true"/>}{working ? 'Preparing…' : state === 'saved' ? 'Saved' : 'Download'}</summary>
      <div className="menu-list">
        <Button variant="quiet" disabled={working} onClick={() => pick('pdf')}>Report (PDF)</Button>
        <Button variant="quiet" disabled={working} onClick={() => pick('json')}>Data (JSON)</Button>
      </div>
    </details>
    <p className="sr-only" role="status">{working ? 'Preparing the download' : state === 'saved' ? 'Download saved' : ''}</p>
    {error && <p className="field-error mt-2" role="alert">{error}</p>}
  </div>
}
