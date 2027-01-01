import React from 'react'

/** tone: case, control, unsure, brand or none. diagnosis picks the word and tone from a recorded label. */
export default function Tag({ tone, diagnosis, children }) {
  if (diagnosis !== undefined) return <Tag tone={diagnosis ? 'case' : 'control'}>{diagnosis ? "Alzheimer's" : 'Control'}</Tag>
  return <span className={`tag ${tone === 'unsure' ? 'hatch' : ''}`} data-tone={tone}>{children}</span>
}
