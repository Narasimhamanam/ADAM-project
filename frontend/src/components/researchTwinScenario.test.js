import { describe, expect, it } from 'vitest'
import { DEMO_HORIZONS, DEMO_INTERVALS, DEMO_SCENARIOS, simulateResearchTwin } from './researchTwinScenario'

describe('synthetic research twin', () => {
  it('has deterministic isolated results with bounded scheduled visits', () => {
    for (const { id } of DEMO_SCENARIOS) {
      for (const horizon of DEMO_HORIZONS) {
        for (const interval of DEMO_INTERVALS) {
          const result = simulateResearchTwin(id, horizon, interval)
          expect(result).toEqual(simulateResearchTwin(id, horizon, interval))
          expect(result.visits).toHaveLength(Math.floor(horizon / interval))
          expect(result.visits.every(visit => visit.day > 180 && visit.day <= 180 + horizon)).toBe(true)
          expect(result.recorded + result.missing).toBe(result.visits.length)
        }
      }
    }
    const modified = simulateResearchTwin('regular', 90, 30)
    modified.history[0].value = 999
    expect(simulateResearchTwin('regular', 90, 30).history[0].value).toBe(52)
  })

  it('abstains on a method change even with complete data', () => {
    const result = simulateResearchTwin('shift', 180, 30)
    expect(result.coverage).toBe(1)
    expect(result.latestComparableDelta).toBeNull()
    expect(result.flags.join()).toMatch(/method changed/i)
  })

  it('keeps missing observations null and never infers future values', () => {
    const result = simulateResearchTwin('missing', 60, 30)
    expect(result).toBeNull()
    const missing = simulateResearchTwin('missing', 30, 30)
    expect(missing.visits[0].value).toBeNull()
    expect(missing.coverage).toBe(0)
    expect(missing.latestComparableDelta).toBeNull()
    expect(missing.lastRecordedDemoDay).toBe(180)
    expect(simulateResearchTwin('missing', 180, 30).coverage).toBe(1 / 6)
  })

  it('distinguishes no scheduled visits from zero coverage and rejects arbitrary inputs', () => {
    const result = simulateResearchTwin('regular', 30, 90)
    expect(result.coverage).toBeNull()
    expect(result.flags.join()).toMatch(/no measurement is scheduled/i)
    expect(simulateResearchTwin('regular', 90, 30).latestComparableDelta).toBe(3)
    expect(simulateResearchTwin('unknown', 180, 30)).toBeNull()
    expect(simulateResearchTwin('regular', 180, 1)).toBeNull()
    expect(simulateResearchTwin('regular', '180', 30)).toBeNull()
  })
})
