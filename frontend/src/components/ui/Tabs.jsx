import React, { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'

/** Switches a panel on the same page. items: [value, label] pairs. */
export default function Tabs({ label, items, value, onChange, panel }) {
  const list = useRef(null)
  const move = event => {
    const last = items.length - 1
    const index = items.findIndex(([item]) => item === value)
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key]
    if (next === undefined) return
    event.preventDefault()
    onChange(items[next][0])
    list.current.children[next].focus()
  }
  return <div ref={list} role="tablist" aria-label={label} className="tabs" onKeyDown={move}>
    {items.map(([item, text]) => <button key={item} type="button" role="tab" className="tab" aria-selected={item === value}
      aria-controls={panel} tabIndex={item === value ? 0 : -1} onClick={() => onChange(item)}>{text}</button>)}
  </div>
}

/** Tabs with their own addresses. items: [address, label] pairs. */
export function TabLinks({ label, items, onPoint }) {
  const nav = useRef(null)
  const { pathname } = useLocation()
  // On a phone the row is wider than the screen. Bring the current tab into it.
  useEffect(() => {
    const current = nav.current.querySelector('[aria-current="page"]')
    if (current) nav.current.scrollLeft = current.offsetLeft - (nav.current.clientWidth - current.offsetWidth) / 2
  }, [pathname])
  return <nav ref={nav} aria-label={label} className="tabs">
    {items.map(([to, text]) => <NavLink key={to} to={to} end className="tab" onPointerEnter={() => onPoint?.(to)} onFocus={() => onPoint?.(to)}>{text}</NavLink>)}
  </nav>
}
