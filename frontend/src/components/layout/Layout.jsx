import React, { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { ConversationProvider } from '../../context/Conversation'
import { preload } from '../../pages'
import { TabLinks } from '../ui/Tabs'
import ServerNotice from './ServerNotice'
import SiteHeader, { TabBar } from './SiteHeader'
import Tissue from './Tissue'
import { destinationOf, titleOf } from './navigation'

export default function Layout({ children }) {
  const { pathname } = useLocation()
  useEffect(() => { document.title = titleOf(pathname) }, [pathname])

  const group = destinationOf(pathname)
  return <ConversationProvider>
    <a href="#main" className="skip-link">Skip to content</a>
    <Tissue/>
    <SiteHeader/>
    <ServerNotice/>
    <main id="main" tabIndex={-1} className="page" data-page={group?.label.toLowerCase()}>
      {group?.pages.length > 1 && <TabLinks label={`${group.label} pages`} items={group.pages} onPoint={preload}/>}
      {children}
    </main>
    <footer className="site-footer">
      <p>Research use only. ADAM-1 Enhanced is not a medical device and gives no diagnosis or advice.</p>
      <p><Link className="link" to="/evidence/reliability">How reliable are the models?</Link> <Link className="link" to="/glossary">What the terms mean</Link> <Link className="link" to="/settings">Settings</Link></p>
    </footer>
    <TabBar/>
  </ConversationProvider>
}
