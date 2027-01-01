import React, { useId, useMemo, useState } from 'react'
import { Field } from './Field'

const SHOWN = 8

/**
 * Type a few letters, then pick. options: { value, label, detail }.
 * text is what the field shows before anyone types, normally the current choice.
 */
export default function Combobox({ label, hint, options = [], text = '', onChoose, onOpen, loading, problem, placeholder, className }) {
  const id = useId()
  const [typed, setTyped] = useState(null)
  const [active, setActive] = useState(-1)
  const open = typed !== null
  const matches = useMemo(() => {
    const words = (typed ?? '').trim().toLowerCase().split(/\s+/)
    return options.filter(option => words.every(word => `${option.label} ${option.detail ?? ''}`.toLowerCase().includes(word)))
  }, [options, typed])
  const shown = matches.slice(0, SHOWN)

  const close = () => { setTyped(null); setActive(-1) }
  const choose = option => { close(); onChoose(option) }
  const key = event => {
    if (event.key === 'Escape') return close()
    if (event.key === 'Enter') {
      event.preventDefault()
      const exact = options.find(option => option.label.toLowerCase() === (typed ?? '').trim().toLowerCase())
      const option = shown[active] ?? exact ?? (shown.length === 1 ? shown[0] : undefined)
      if (open && option) choose(option)
      return
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    if (!open) return setTyped('')
    setActive(index => shown.length ? (index + step + shown.length + (index < 0 && step < 0 ? 1 : 0)) % shown.length : -1)
  }

  return <Field label={label} hint={hint} className={`combobox ${className ?? ''}`}>{props => <>
    <input {...props} type="text" role="combobox" autoComplete="off" spellCheck="false" autoCapitalize="characters" placeholder={placeholder}
      aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
      value={typed ?? text} onFocus={event => { onOpen?.(); event.target.select() }} onClick={() => setTyped(value => value ?? '')}
      onChange={event => { setTyped(event.target.value); setActive(-1) }} onKeyDown={key} onBlur={close}/>
    {/* Pressing the list must not take focus from the field, or the list would close first. */}
    {open && <div className="combobox-list" onPointerDown={event => event.preventDefault()}>
      <ul id={`${id}-list`} role="listbox" aria-label={label}>
        {shown.map((option, index) => <li key={option.value} id={`${id}-${index}`} role="option" aria-selected={index === active} onClick={() => choose(option)}>
          <span className="font-semibold">{option.label}</span> <span className="text-sm text-muted">{option.detail}</span></li>)}
      </ul>
      <p className="combobox-note" role="status">{problem || (loading ? 'Loading the list…' : !matches.length ? `Nothing matches “${typed}”.`
        : matches.length > SHOWN ? `${matches.length - SHOWN} more. Keep typing to narrow it down.` : '')}</p>
    </div>}
  </>}</Field>
}
