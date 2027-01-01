import React, { lazy, Suspense, useEffect, useState } from 'react'
import { Search as Icon } from 'lucide-react'

const load = () => import('./Palette')
const Palette = lazy(load)
const apple = /Mac|iPhone|iPad/.test(navigator.platform ?? '')

/** Opens search from the header or with Ctrl K. The search itself is only loaded when it is wanted. */
export default function Search() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const key = event => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      event.preventDefault()
      setOpen(true)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  const ready = () => { load().catch(() => {}) }
  return <>
    <button type="button" className="search-button" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" onPointerEnter={ready} onFocus={ready} onClick={() => setOpen(true)}>
      <Icon size={20} aria-hidden="true"/><span>Search</span><kbd aria-hidden="true">{apple ? '⌘K' : 'Ctrl K'}</kbd></button>
    {open && <Suspense fallback={null}><Palette onClose={() => setOpen(false)}/></Suspense>}
  </>
}
