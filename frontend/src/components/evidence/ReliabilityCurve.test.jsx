// @vitest-environment jsdom
import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import ReliabilityCurve from './ReliabilityCurve'

afterEach(cleanup)

it('draws a point only where there were visits, and says each one in words', () => {
  render(<ReliabilityCurve bins={[{ bin: 0, n: 10, mean_predicted: .1, observed_rate: .2 }, { bin: 1, n: 0, mean_predicted: null, observed_rate: null }, { bin: 2, n: 5, mean_predicted: .9, observed_rate: .6 }]}/>)
  expect(document.querySelectorAll('.chart-dot')).toHaveLength(2)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Score against what was recorded: scores near 10%, 20% had the label; scores near 90%, 60% had the label')
  expect(document.querySelector('figcaption').textContent).toContain('15 visits')
})
