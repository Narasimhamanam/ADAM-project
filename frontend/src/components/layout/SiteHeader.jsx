import React from 'react'
import { Link, useLocation } from 'react-router'
import { Brain, Settings2 } from 'lucide-react'
import Search from '../search/Search'
import ThemePicker from '../ui/ThemePicker'
import { preload } from '../../pages'
import { DESTINATIONS, destinationOf } from './navigation'

function Destinations({ className, label, icons }) {
  const here = destinationOf(useLocation().pathname)
  return <nav aria-label={label} className={className}>
    {DESTINATIONS.map(destination => {
      const { to, label: name, icon: Icon } = destination
      return <Link key={to} to={to} aria-current={destination === here ? 'true' : undefined}
        onPointerEnter={() => preload(to)} onFocus={() => preload(to)}>
        {icons && <Icon size={22} strokeWidth={1.75} aria-hidden="true"/>}{name}</Link>
    })}
  </nav>
}

export default function SiteHeader() {
  return <header className="site-header">
    <div className="glass-bar">
      <Link to="/overview" className="site-mark"><span className="site-brain"><Brain size={20} aria-hidden="true"/></span><span>ADAM-1 <span className="font-normal">Enhanced</span></span></Link>
      <Destinations className="site-nav" label="Main"/>
      <Search/>
      <button type="button" className="icon-button" popovertarget="display-options" aria-label="Display options"><Settings2 size={20} aria-hidden="true"/></button>
      <div id="display-options" popover="auto" className="display-options">
        <p className="font-semibold">Theme</p>
        <ThemePicker/>
        <Link to="/settings" className="link" onClick={event => event.currentTarget.closest('[popover]').hidePopover?.()}>All settings</Link>
      </div>
    </div>
  </header>
}

/** The same four destinations, within reach of a thumb. Only on phones. */
export const TabBar = () => <Destinations className="tab-bar" label="Main, bottom" icons/>
