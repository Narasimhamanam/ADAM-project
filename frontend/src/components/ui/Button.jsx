import React from 'react'
import { Link } from 'react-router'

/**
 * One button for the whole site. variant: primary, secondary, quiet or danger.
 * busy: text to show while working. The button stays focusable, so nobody loses their place.
 * to: makes it a link with the same look.
 */
export default function Button({ variant = 'secondary', busy, disabled, to, icon: Icon, onClick, className = '', children, ...rest }) {
  const shared = { className: `btn ${className}`, 'data-variant': variant, ...rest }
  const content = <>{Icon && <Icon size={18} aria-hidden="true"/>}{busy || children}</>
  if (to) return <Link to={to} {...shared} onClick={onClick}>{content}</Link>
  const blocked = Boolean(busy || disabled)
  return <button type="button" {...shared} aria-disabled={blocked || undefined}
    onClick={event => { if (blocked) event.preventDefault(); else onClick?.(event) }}>{content}</button>
}
