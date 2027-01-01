import React from 'react'

const W = 640, H = 170, L = 42, R = 12, T = 12, B = 30

/** One observed series against study day. Gaps in the record are not filled in. */
export function VisitChart({ visits, label, read, max, format }) {
  const points = visits.map(v => ({ x: v.study_day, y: read(v) })).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y))
  if (points.length < 2) return null
  const days = points.map(p => p.x), first = Math.min(...days), last = Math.max(...days)
  const top = max ?? Math.max(...points.map(p => p.y)) * 1.1
  const x = d => last === first ? (L + W - R) / 2 : L + (d - first) / (last - first) * (W - L - R)
  const y = v => H - B - v / (top || 1) * (H - T - B)
  return <figure className="text-xs text-surface-300">
    <figcaption className="font-semibold mb-1">{label}</figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto text-teal-700 dark:text-teal-300" role="img"
      aria-label={`${label}: ${points.map(p => `day ${p.x}, ${format(p.y)}`).join('; ')}`}>
      {[0, .5, 1].map(f => <g key={f}>
        <line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke="currentColor" strokeOpacity=".18"/>
        <text x={L - 6} y={y(top * f) + 4} textAnchor="end" fontSize="11" fill="currentColor">{format(top * f)}</text></g>)}
      <polyline points={points.map(p => `${x(p.x)},${y(p.y)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2"/>
      {points.map((p, i) => <circle key={i} cx={x(p.x)} cy={y(p.y)} r="4" fill="currentColor"><title>{`Day ${p.x}: ${format(p.y)}`}</title></circle>)}
      <text x={L} y={H - 8} fontSize="11" fill="currentColor">Day {first}</text>
      {last > first && <text x={W - R} y={H - 8} textAnchor="end" fontSize="11" fill="currentColor">Day {last}</text>}
    </svg>
  </figure>
}

const number = digits => v => Number.isFinite(v) ? v.toFixed(digits) : 'Not recorded'
const flag = v => v === 1 ? 'Yes' : v === 0 ? 'No' : 'Not recorded'
const GROUPS = [
  ['Clinical', [
    ['Age', v => v.clinical.age, number(0)],
    ['Clinical frailty scale', v => v.clinical.clinical_frailty_scale, number(0)],
    ['Malnutrition indicator', v => v.clinical.malnutrition_indicator_sco, number(0)],
    ['Proton pump inhibitor', v => v.clinical.ppi, flag],
    ['Antibiotics in past 6 months', v => v.clinical.abx6mo, flag],
  ]],
  ['Gut community', [
    ['Shannon diversity', v => v.diversity.shannon_index, number(2)],
    ['Simpson diversity', v => v.diversity.simpson_index, number(3)],
    ['Largest single species (share)', v => v.diversity.berger_parker_dominance, number(3)],
    ['Bray–Curtis distance from first visit', v => v.diversity.bray_curtis_to_baseline, number(3)],
  ]],
]

/** Recorded measurements, one column per visit. */
export function VisitMeasurements({ visits }) {
  const species = Object.keys(visits[0]?.species || {})
  const groups = [...GROUPS, ['Species abundance (%)', species.map(name => [name, v => v.species[name], number(2), true])]]
  const cell = 'px-3 py-2 text-left whitespace-nowrap'
  return <div className="overflow-x-auto rounded-lg border border-surface-700" tabIndex={0} role="region" aria-label="Measurements by visit">
    <table className="w-full text-xs tabular-nums text-surface-200">
      <thead><tr><th scope="col" className={cell}>Measurement</th>
        {visits.map((v, i) => <th scope="col" className={cell} key={v.sample_id || i}>Day {v.study_day ?? '—'}
          <small className="block font-normal text-surface-400">{v.sample_id}</small></th>)}</tr></thead>
      {groups.map(([title, rows]) => <tbody key={title}>
        <tr className="bg-surface-800"><th scope="rowgroup" colSpan={visits.length + 1} className={cell}>{title}</th></tr>
        {rows.map(([name, read, format, italic]) => <tr key={name} className="border-t border-surface-700/60">
          <th scope="row" className={cell + ' font-medium' + (italic ? ' italic' : '')}>{name}</th>
          {visits.map((v, i) => <td className={cell} key={v.sample_id || i}>{format(read(v))}</td>)}</tr>)}
      </tbody>)}
    </table></div>
}
