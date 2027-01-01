// @vitest-environment jsdom
import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import Contributions from './Contributions'

afterEach(cleanup)
const features = [{ feature: 'ppi', feature_value: 1, shap_value: .5 }, { feature: 'clinical_frailty_scale', feature_value: null, shap_value: -1 }]

it('scales each bar to the largest push and says its direction without colour', () => {
  render(<Contributions features={features}/>)
  const rows = screen.getAllByRole('listitem')
  expect(rows.map(row => row.dataset.push)).toEqual(['up', 'down'])
  expect(rows.map(row => row.querySelector('.contribution-axis span').style.getPropertyValue('--size'))).toEqual(['25%', '50%'])
  expect(rows[0].textContent).toMatch(/\+0\.50$/)
  expect(rows[1].textContent).toMatch(/Not recorded/i)
})

it('names the scale of each model, and never calls a push a cause', () => {
  for (const [model, scale] of [['xgboost', 'log odds'], ['randomforest', 'probability'], ['logisticregression', 'coefficient']]) {
    render(<Contributions features={features} model={model}/>)
    expect(document.body.textContent).toContain(scale)
    expect(document.body.textContent).toContain('not what causes')
    cleanup()
  }
})

it('says so when there is nothing to show', () => {
  render(<Contributions features={[]}/>)
  expect(screen.getByText('No breakdown is available for this score.')).toBeTruthy()
})
