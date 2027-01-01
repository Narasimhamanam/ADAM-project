import React, { useEffect, useRef } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router'
import { ConversationProvider } from '../../context/Conversation'
import { preload } from '../../pages'
import { TabLinks } from '../ui/Tabs'
import ServerNotice from './ServerNotice'
import SiteHeader, { TabBar } from './SiteHeader'
import Tissue from './Tissue'
import { destinationOf, titleOf } from './navigation'

export default function Layout({ children }) {
  const { pathname, hash } = useLocation()
  const movement = useNavigationType()
  const main = useRef(null)
  const opened = useRef(pathname)
  useEffect(() => {
    document.title = titleOf(pathname)
    if (opened.current === pathname) return
    opened.current = pathname
    // A new page starts at the top, and a screen reader starts reading there. Back keeps its place.
    if (movement !== 'POP' && !hash) { scrollTo(0, 0); main.current.focus({ preventScroll: true }) }
  }, [pathname, hash, movement])

  const group = destinationOf(pathname)
  return <ConversationProvider>
    <a href="#main" className="skip-link">Skip to content</a>
    <Tissue/>
    <SiteHeader/>
    <ServerNotice/>
    <main id="main" ref={main} tabIndex={-1} className="page" data-page={group?.label.toLowerCase()}>
      {group?.pages.length > 1 && <TabLinks label={`${group.label} pages`} items={group.pages} onPoint={preload}/>}
      {children}
    </main>
    <footer className="site-footer">
      <p>Research use only. ADAM-1 Enhanced is not a medical device and gives no diagnosis or advice.</p>
      <p><Link className="link" to="/evidence/reliability">How reliable are the models?</Link> <Link className="link" to="/settings">Settings</Link></p>
    </footer>
    <TabBar/>
  </ConversationProvider>
}
