import React from 'react'

/**
 * A score is never shown alone when its range is known. Draws the score, its range, and the line
 * that means guessing. Ranges that include guessing are hatched, and the text says so.
 *
 * rows: { label, detail, value, low, high }. low and high are left out when none were recorded.
 */
export default function Interval({ name, rows, guess, guessLabel, domain = [0, 1], digits = 3 }) {
  const [start, end] = domain
  const at = value => `${Number(((value - start) / (end - start) * 100).toFixed(3))}%`
  const show = value => value.toFixed(digits).replace('-', '−')

  return <div className="intervals">
    {rows.map(({ label, detail, value, low, high }) => {
      const ranged = low != null && high != null
      const sure = !ranged || guess == null || low > guess || high < guess
      const text = [
        `${name} ${show(value)}${ranged ? `, 95% range ${show(low)} to ${show(high)}.` : '. No range was recorded.'}`,
        ranged && guess != null && `${guessLabel ?? `Guessing is ${guess}`}, which is ${sure ? 'outside' : 'inside'} the range.`,
      ].filter(Boolean).join(' ')
      return <div key={label} className="interval">
        <div><strong className="font-semibold">{label}</strong>{detail && <span className="block text-sm text-muted">{detail}</span>}</div>
        <div className="interval-axis" role="img" aria-label={text} data-sure={sure}
          style={{ '--value': at(value), '--low': ranged ? at(low) : undefined, '--high': ranged ? at(high) : undefined, '--guess': guess == null ? undefined : at(guess),
            '--from': ranged && high > low ? `${((value - low) / (high - low) * 100).toFixed(1)}%` : undefined }}>
          {guess != null && <span className="interval-guess"/>}
          {ranged && <span className="interval-range"/>}
          <span className="interval-dot"/>
        </div>
        <div className="interval-value figure" aria-hidden="true"><strong>{show(value)}</strong>
          <span className="text-xs text-muted">{ranged ? `${show(low)} to ${show(high)}` : 'no range recorded'}</span></div>
      </div>
    })}
    <div className="interval" aria-hidden="true"><div className="hidden sm:block"/>
      <div className="interval-scale figure"><span style={{ '--at': at(start) }}>{start}</span>
        {guess != null && <span className="interval-scale-guess" style={{ '--at': at(guess) }}>{guessLabel ?? `${guess} is guessing`}</span>}
        <span style={{ '--at': at(end) }}>{end}</span></div></div>
  </div>
}
