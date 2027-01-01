import React from 'react'

/** tone: unsure for a caveat, case for a failure, none for information. */
export default function Notice({ tone, title, children, ...rest }) {
  return <div className="notice" data-tone={tone} {...rest}>{title && <strong>{title}</strong>}{children}</div>
}
