import { useEffect } from 'react'

/**
 * Keeps --keyboard equal to the part of the page an on-screen keyboard covers. Android shrinks the page
 * instead (see the viewport tag in index.html), so there it stays 0. Safari draws the keyboard over it.
 */
export function useKeyboardInset() {
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const root = document.documentElement
    const measure = () => {
      const covered = view.scale > 1.01 ? 0 : Math.max(0, Math.round(innerHeight - view.height - view.offsetTop))
      root.style.setProperty('--keyboard', `${covered}px`)
    }
    measure()
    view.addEventListener('resize', measure)
    view.addEventListener('scroll', measure)
    return () => { view.removeEventListener('resize', measure); view.removeEventListener('scroll', measure); root.style.removeProperty('--keyboard') }
  }, [])
}
