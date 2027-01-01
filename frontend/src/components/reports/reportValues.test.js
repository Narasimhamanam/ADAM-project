import { describe, expect, it } from 'vitest'
import { describeRisk, formatReference, orMissing, topContributions } from './reportValues'

describe('report values', () => {
  it('never substitutes a score when the prediction is missing', () => {
    for (const missing of [null, undefined, {}, { alzheimers_risk_probability: null }, { alzheimers_risk_probability: NaN }]) {
      expect(describeRisk(missing)).toMatchObject({ available: false, percent: 'Unavailable', label: 'PREDICTION UNAVAILABLE' })
    }
  })
  it('labels each sample by its own score', () => {
    expect(describeRisk({ alzheimers_risk_probability: 0.91 })).toMatchObject({ percent: '91.0%', isHigh: true })
    expect(describeRisk({ alzheimers_risk_probability: 0 })).toMatchObject({ available: true, percent: '0.0%', isHigh: false })
  })
  it('separates contribution directions and marks missing covariates', () => {
    const prediction = { feature_contributions: [{ feature: 'A', shap_value: 0.5 }, { feature: 'B', shap_value: -0.25 }] }
    expect(topContributions(prediction, 'increasing')).toEqual(['A (SHAP +0.500)'])
    expect(topContributions(prediction, 'decreasing')).toEqual(['B (SHAP -0.250)'])
    expect(orMissing(0)).toBe('0')
    expect(orMissing(null)).toBe('Not recorded')
  })
  it('formats indexed references', () => {
    expect(formatReference({ authors: 'X', title: 'T', journal: 'J', year: 2019, pmid: '1' })).toBe('X. T. J (2019). PMID 1')
  })
})
