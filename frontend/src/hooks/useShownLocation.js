import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigationType } from 'react-router'
import { PAGES } from '../pages'

const view = ({ pathname, search }) => {
  const query = new URLSearchParams(search)
  return { pathname, participant: query.get('participant'), tab: query.get('tab') }
}
const onScreen = element => { const { top, bottom } = element.getBoundingClientRect(); return bottom >= 0 && top <= innerHeight }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const toAnchor = hash => hash && document.getElementById(hash.slice(1))?.scrollIntoView()

/** Gives the browser one element to follow from the old view to the new one. */
function follow(selector) {
  const element = selector && document.querySelector(selector)
  if (!element || !onScreen(element)) return () => {}
  element.style.viewTransitionName = 'participant'
  return () => { element.style.viewTransitionName = '' }
}

/**
 * The location the site draws. It follows the address, but waits for the next page's code, so the
 * old page stays until the new one is complete. Then the browser fades between the two.
 *
 * Changing a filter or a field is drawn at once. Only a new page, participant or tab is a new view.
 */
export function useShownLocation() {
  const location = useLocation()
  const movement = useNavigationType()
  const [shown, setShown] = useState(location)
  const places = useRef(new Map()) // how far down each visited view was

  useEffect(() => {
    // The browser cannot restore a place on a page that is not drawn yet, so this does it. Reloading is left to the browser.
    history.scrollRestoration = 'manual'
    const leave = () => { history.scrollRestoration = 'auto' }
    addEventListener('pagehide', leave)
    return () => { leave(); removeEventListener('pagehide', leave) }
  }, [])
  const { pathname, hash } = useRef(location).current
  useEffect(() => { if (hash) PAGES[pathname]?.ready().then(() => setTimeout(() => toAnchor(hash)), () => {}) }, [pathname, hash])

  useLayoutEffect(() => {
    if (location === shown) return
    const from = view(shown), to = view(location)
    const newPage = from.pathname !== to.pathname, newPerson = from.participant !== to.participant
    if (!newPage && !newPerson && from.tab === to.tab) {
      setShown(location)
      if (location.key !== shown.key) toAnchor(location.hash)
      return
    }

    let current = true
    const slow = setTimeout(() => { document.documentElement.dataset.loading = '' }, 300)
    const settle = () => { clearTimeout(slow); delete document.documentElement.dataset.loading }
    const person = !newPage && newPerson && CSS.escape(to.participant ?? from.participant)
    const row = person && `.people [data-person="${person}"]`, title = person && `.record [data-person="${person}"]`

    const draw = () => {
      places.current.set(shown.key, scrollY)
      if (!from.participant) places.current.set(from.pathname, scrollY)
      flushSync(() => setShown(location))
      if (!newPage && !newPerson) return
      if (location.hash) return toAnchor(location.hash)
      const closed = !newPage && !to.participant
      scrollTo(0, (movement === 'POP' ? places.current.get(location.key) : closed ? places.current.get(to.pathname) : 0) ?? 0)
      // Reading starts again at the top of a new page, and when what had focus is no longer there.
      if (movement !== 'POP' && (newPage || !document.activeElement?.getClientRects().length)) document.getElementById('main')?.focus({ preventScroll: true })
    }

    // A page that fails to load is drawn all the same: the error boundary says what happened.
    Promise.resolve(PAGES[to.pathname]?.ready()).catch(() => {}).then(() => {
      if (!current) return
      settle()
      if (!document.startViewTransition || calm() || !document.querySelector('main h1')) return draw()
      const release = follow(to.participant ? row : title)
      let releaseNew = () => {}
      const transition = document.startViewTransition(() => { draw(); release(); releaseNew = follow(to.participant ? title : row) })
      transition.ready.catch(() => {}) // skipped, for example because the tab is hidden
      transition.finished.finally(() => releaseNew())
    })
    return () => { current = false; settle() }
  }, [location, shown, movement])

  return shown
}
