import React from 'react'

const SIZE = 320, LEFT = 44, BOTTOM = 40, TOP = 12, RIGHT = 12
const x = value => LEFT + value * (SIZE - LEFT - RIGHT)
const y = value => SIZE - BOTTOM - value * (SIZE - TOP - BOTTOM)
const percent = value => `${Math.round(value * 100)}%`

/** Score given against share of visits that really had the label. The dashed line is a perfect match. */
export default function ReliabilityCurve({ bins }) {
  const points = bins.filter(bin => bin.n > 0 && Number.isFinite(bin.observed_rate))
  return <figure className="curve">
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Score against what was recorded: ${points.map(bin => `scores near ${percent(bin.mean_predicted)}, ${percent(bin.observed_rate)} had the label`).join('; ')}`}>
      {[0, .5, 1].map(tick => <g key={tick}><line x1={x(0)} x2={x(1)} y1={y(tick)} y2={y(tick)} className="chart-grid"/>
        <text x={LEFT - 8} y={y(tick) + 4} textAnchor="end">{percent(tick)}</text>
        <text x={x(tick)} y={SIZE - BOTTOM + 18} textAnchor={tick === 0 ? 'start' : tick === 1 ? 'end' : 'middle'}>{percent(tick)}</text></g>)}
      <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} className="chart-reference"/>
      <text x={x(.6)} y={y(.72)} textAnchor="end">Perfect match</text>
      <polyline points={points.map(bin => `${x(bin.mean_predicted)},${y(bin.observed_rate)}`).join(' ')} className="chart-line"/>
      {points.map(bin => <circle key={bin.bin} cx={x(bin.mean_predicted)} cy={y(bin.observed_rate)} r="5" className="chart-dot"><title>{`Score near ${percent(bin.mean_predicted)}: ${percent(bin.observed_rate)} of ${bin.n} visits had the label`}</title></circle>)}
      <text x={x(.5)} y={SIZE - 4} textAnchor="middle">Score given</text>
    </svg>
    <figcaption className="text-sm text-muted">Up: share of visits with the Alzheimer&apos;s label. {points.reduce((sum, bin) => sum + bin.n, 0)} visits, one repeat.</figcaption>
  </figure>
}
