/** An isolated example data generator. No real participant/model inputs are accepted. */
export const DEMO_HORIZONS = Object.freeze([30, 90, 180])
export const DEMO_INTERVALS = Object.freeze([30, 60, 90])
export const DEMO_SCENARIOS = Object.freeze([
  Object.freeze({ id: 'regular', label: 'Regular observations' }),
  Object.freeze({ id: 'missing', label: 'Missed measurements' }),
  Object.freeze({ id: 'shift', label: 'Measurement method changes' }),
])

const START_DAY = 180
const HISTORY = [
  { day: 0, value: 52, method: 'A' },
  { day: 90, value: 56, method: 'A' },
  { day: START_DAY, value: 55, method: 'A' },
]
const POINTS = {
  regular: [57, 59, 58, 60, 59, 61],
  missing: [null, null, 58, null, null, null],
  shift: [72, 74, 73, 75, 74, 76],
}

export function simulateResearchTwin(scenario, horizon, interval) {
  if (
    !DEMO_SCENARIOS.some(option => option.id === scenario) ||
    !DEMO_HORIZONS.includes(horizon) ||
    !DEMO_INTERVALS.includes(interval)
  ) return null

  const visits = Array.from({ length: Math.floor(horizon / interval) }, (_, index) => {
    const offset = (index + 1) * interval
    return {
      day: START_DAY + offset,
      value: POINTS[scenario][offset / 30 - 1],
      method: scenario === 'shift' ? 'B' : 'A',
    }
  })
  const recorded = visits.filter(visit => visit.value !== null)
  const last = recorded.at(-1)
  const baseline = HISTORY.at(-1)
  const comparable = Boolean(last && last.method === baseline.method)
  const flags = []
  if (!visits.length) flags.push('No measurement is scheduled inside this window.')
  if (recorded.length < visits.length) {
    flags.push('Some scheduled measurements are missing. Missing values are not estimated.')
  }
  if (last && !comparable) {
    flags.push('The method changed. Review comparability before interpreting the difference.')
  }

  return {
    history: HISTORY.map(point => ({ ...point })),
    visits,
    recorded: recorded.length,
    missing: visits.length - recorded.length,
    coverage: visits.length ? recorded.length / visits.length : null,
    latestComparableDelta: comparable ? last.value - baseline.value : null,
    lastRecordedDemoDay: last?.day ?? baseline.day,
    flags,
  }
}
