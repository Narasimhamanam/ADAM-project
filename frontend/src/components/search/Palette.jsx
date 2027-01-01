import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Command } from 'cmdk'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { X } from 'lucide-react'
import { queries } from '../../api/queries'
import { useRecent } from '../../hooks/useRecent'
import { preload } from '../../pages'
import { find } from './results'

/** Search for a page, a participant, a sample or a term, or hand the words to AIRA. */
export default function Palette({ onClose }) {
  const dialog = useRef(null)
  const navigate = useNavigate()
  const recent = useRecent()
  const people = useQuery(queries.participants())
  const [text, setText] = useState('')
  const groups = useMemo(() => find(text, { subjects: people.data?.subjects, recent }), [text, people.data, recent])
  const best = groups[0]?.items[0]?.id ?? ''
  const [chosen, choose] = useState(best)
  useEffect(() => choose(best), [best, text])
  useEffect(() => { dialog.current.showModal(); dialog.current.querySelector('input').focus() }, [])

  // Closing first returns focus to where it was, before the next page takes it.
  const open = to => { dialog.current.close(); navigate(to) }
  const note = people.isError ? 'Participants cannot be searched, because the server is not answering.' : people.isPending ? 'Loading participants…' : ''

  return <dialog ref={dialog} className="palette" aria-label="Search" onClose={onClose} onClick={event => { if (event.target === dialog.current) dialog.current.close() }}>
    <Command label="Search the site" shouldFilter={false} loop value={chosen} onValueChange={choose}>
      <div className="palette-field">
        <Command.Input value={text} onValueChange={setText} placeholder="Page, participant or term" maxLength={500}/>
        <button type="button" className="icon-button" aria-label="Close search" onClick={() => dialog.current.close()}><X size={20} aria-hidden="true"/></button>
      </div>
      <Command.List label="Results">
        {groups.map(({ name, items }) => <Command.Group key={name} heading={name}>
          {items.map(({ id, to, name: title, detail }) => <Command.Item key={id} value={id} onSelect={() => open(to)} onPointerEnter={() => preload(to.split(/[?#]/)[0])}>
            <strong>{title}</strong>{detail && <> <span>{detail}</span></>}</Command.Item>)}
        </Command.Group>)}
      </Command.List>
      <p className="palette-note" role="status">{note}</p>
    </Command>
  </dialog>
}
