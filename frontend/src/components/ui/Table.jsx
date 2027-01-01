import React, { useEffect, useRef, useState } from 'react'

/**
 * columns: names, or { label, number: true } for right-aligned figures. rows: arrays of cells.
 * The first cell of each row is its heading. stack turns rows into blocks on phones, for short tables.
 */
export default function Table({ caption, hideCaption, columns, rows, stack = true }) {
  const wrap = useRef(null)
  const [scrolls, setScrolls] = useState(false)
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setScrolls(wrap.current.scrollWidth > wrap.current.clientWidth))
    watch.observe(wrap.current)
    watch.observe(wrap.current.firstElementChild) // the table can grow on its own, when its font arrives
    return () => watch.disconnect()
  }, [])
  const heads = columns.map(column => typeof column === 'string' ? { label: column } : column)
  // A scrolling area needs a tab stop, so the keyboard can scroll it.
  return <div ref={wrap} className="table-wrap" {...(scrolls && { tabIndex: 0, role: 'region', 'aria-label': caption })}>
    <table className="table" data-stack={stack || undefined}>
      <caption className={hideCaption ? 'sr-only' : undefined}>{caption}</caption>
      <thead><tr>{heads.map(({ key, label, number }) => <th key={key ?? label} scope="col" className={number ? 'number' : undefined}>{label}</th>)}</tr></thead>
      <tbody>{rows.map((cells, row) => <tr key={row}>{cells.map((cell, index) => index === 0
        ? <th key={index} scope="row">{cell}</th>
        : <td key={index} data-label={typeof heads[index].label === 'string' ? heads[index].label : undefined} className={heads[index].number ? 'number' : undefined}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>
}
