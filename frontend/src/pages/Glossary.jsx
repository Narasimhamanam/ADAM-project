import React from 'react'
import { GLOSSARY } from '../content/glossary'

export default function Glossary() {
  return <>
    <div className="page-intro"><h1>What the terms mean</h1><p>Short meanings for the words this site uses. Underlined dots on other pages open the same text.</p></div>
    <dl className="glossary">{Object.entries(GLOSSARY).map(([id, { name, meaning }]) => <div key={id} id={id}><dt>{name}</dt><dd>{meaning}</dd></div>)}</dl>
  </>
}
