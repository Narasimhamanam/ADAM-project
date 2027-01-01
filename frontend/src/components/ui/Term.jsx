import React, { useId } from 'react'
import { GLOSSARY } from '../../content/glossary'

/** A word with its meaning one press away. term: a key of the glossary. children: other wording for it. */
export default function Term({ term, children }) {
  const id = useId()
  const { name, meaning } = GLOSSARY[term]
  return <><button type="button" className="term" popovertarget={id}>{children ?? name}</button>
    <span id={id} popover="auto" className="term-meaning"><strong>{name}</strong>{meaning}</span></>
}
