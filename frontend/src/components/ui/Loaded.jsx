import React from 'react'
import Button from './Button'
import Notice from './Notice'

/**
 * Shows a query's data, a place held for it, or what went wrong with a way to try again.
 * what: a plain name for the data, such as "this participant's visits". height keeps the page still.
 */
export default function Loaded({ query, what, height = '12rem', children }) {
  if (query.data !== undefined) return children(query.data)
  if (query.isError) return <Notice tone="case" title={`Could not load ${what}`} role="alert">
    <p>{query.error?.message}</p>
    <Button className="mt-3" onClick={() => query.refetch()}>Try again</Button>
  </Notice>
  return <div className="placeholder" style={{ minHeight: height }} role="status"><span>Loading {what}…</span></div>
}
