import React, { useEffect, useRef, useState } from 'react'

const HEIGHT = 220, LEFT = 44, RIGHT = 16, TOP = 16, BOTTOM = 30

/**
 * One measure against study day. points: { id, x, y }. Gaps in the record are not filled in.
 * The visit list below the chart does the same job for a keyboard, so the chart itself is a picture.
 */
export default function VisitChart({ label, points, format, max, reference, selected, onSelect }) {
  const box = useRef(null)
  const [width, setWidth] = useState(640)
  const [near, setNear] = useState(null)
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([{ contentRect }]) => setWidth(Math.max(260, contentRect.width)))
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [])

  const days = points.map(({ x }) => x), first = Math.min(...days), last = Math.max(...days)
  const top = max ?? (Math.ceil(Math.max(...points.map(({ y }) => y)) * 1.1) || 1)
  const x = day => last === first ? (LEFT + width - RIGHT) / 2 : LEFT + (day - first) / (last - first) * (width - LEFT - RIGHT)
  const y = value => HEIGHT - BOTTOM - value / top * (HEIGHT - TOP - BOTTOM)
  const nearest = event => {
    const at = event.clientX - box.current.getBoundingClientRect().left
    return points.reduce((best, point) => Math.abs(x(point.x) - at) < Math.abs(x(best.x) - at) ? point : best)
  }
  const shown = near ?? points.find(({ id }) => id === selected)

  return <div ref={box} className="visit-chart" onPointerMove={event => setNear(nearest(event))} onPointerLeave={() => setNear(null)}
    onClick={event => onSelect(nearest(event).id)}>
    <svg width={width} height={HEIGHT} role="img" aria-label={`${label} by study day: ${points.map(point => `day ${point.x}, ${format(point.y)}`).join('; ')}`}>
      {[0, .5, 1].map(part => <g key={part}>
        <line x1={LEFT} x2={width - RIGHT} y1={y(top * part)} y2={y(top * part)} className="chart-grid"/>
        <text x={LEFT - 8} y={y(top * part) + 4} textAnchor="end">{format(top * part)}</text></g>)}
      {reference && <g><line x1={LEFT} x2={width - RIGHT} y1={y(reference.value)} y2={y(reference.value)} className="chart-reference"/>
        <text x={LEFT + 4} y={y(reference.value) - 6}>{reference.label}</text></g>}
      {shown && <line x1={x(shown.x)} x2={x(shown.x)} y1={TOP} y2={HEIGHT - BOTTOM} className="chart-cross"/>}
      <polyline points={points.map(point => `${x(point.x)},${y(point.y)}`).join(' ')} className="chart-line"/>
      {points.map(point => <circle key={point.id} cx={x(point.x)} cy={y(point.y)} r={point.id === selected ? 7 : 4.5} className="chart-dot" data-selected={point.id === selected || undefined}/>)}
      <text x={x(first)} y={HEIGHT - 8} textAnchor={last > first ? 'start' : 'middle'}>Day {first}</text>
      {last > first && <text x={x(last)} y={HEIGHT - 8} textAnchor="end">Day {last}</text>}
    </svg>
    {near && <div className="chart-tip" aria-hidden="true" style={{ left: Math.min(Math.max(x(near.x), 60), width - 60), top: y(near.y) }}>
      <strong>{format(near.y)}</strong> <span>Day {near.x}</span></div>}
  </div>
}
