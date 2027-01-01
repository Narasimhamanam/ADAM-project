// @vitest-environment jsdom
import React, { useState } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Button from './Button'
import { Field, Select, TextField } from './Field'
import Interval from './Interval'
import Tabs, { TabLinks } from './Tabs'
import Table from './Table'
import Tag from './Tag'

afterEach(cleanup)

describe('Button', () => {
  it('cannot be pressed twice while it is working, and says so', async () => {
    const press = vi.fn()
    render(<Button onClick={press} busy="Running…">Run analysis</Button>)
    const button = screen.getByRole('button', { name: 'Running…' })
    await userEvent.click(button)
    expect(press).not.toHaveBeenCalled()
    expect(button.getAttribute('aria-disabled')).toBe('true')
  })
})

describe('Field', () => {
  it('gives every control a visible label', () => {
    render(<><Select label="Model" options={[['rf', 'Random forest'], ['xgb', 'XGBoost']]} value="xgb" onChange={() => {}}/>
      <TextField label="Sample ID" value="" onChange={() => {}}/></>)
    expect(screen.getByLabelText('Model').value).toBe('xgb')
    expect(screen.getByLabelText('Sample ID').tagName).toBe('INPUT')
  })

  it('connects an error to its control', () => {
    render(<TextField label="Sample ID" error="Enter a sample ID." value="" onChange={() => {}}/>)
    const input = screen.getByLabelText('Sample ID')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(input.getAttribute('aria-describedby')).textContent).toBe('Enter a sample ID.')
  })

  it('wraps any other control', () => {
    render(<Field label="Notes">{props => <textarea {...props}/>}</Field>)
    expect(screen.getByLabelText('Notes').tagName).toBe('TEXTAREA')
  })
})

describe('Interval', () => {
  const row = { label: 'New people, same cohort', value: 0.77755, low: 0.6796, high: 0.8746 }

  it('says the score, its range and the guessing line in words', () => {
    render(<Interval name="AUROC" guess={0.5} rows={[row]}/>)
    expect(screen.getByRole('img').getAttribute('aria-label'))
      .toBe('AUROC 0.778, 95% range 0.680 to 0.875. Guessing is 0.5, which is outside the range.')
  })

  it('marks a range that includes guessing, so it does not depend on colour', () => {
    render(<Interval name="AUROC" guess={0.5} rows={[{ label: 'A second cohort', value: 0.561, low: 0.474, high: 0.647 }]}/>)
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/inside the range\.$/)
    expect(screen.getByRole('img').dataset.sure).toBe('false')
  })

  it('places the score and both ends on the axis', () => {
    render(<Interval name="AUROC" guess={0.5} domain={[0.4, 1]} rows={[{ label: 'A', value: 0.7, low: 0.55, high: 0.85 }]}/>)
    const axis = screen.getByRole('img')
    expect(axis.style.getPropertyValue('--low')).toBe('25%')
    expect(axis.style.getPropertyValue('--value')).toBe('50%')
    expect(axis.style.getPropertyValue('--high')).toBe('75%')
  })

  it('never draws a range that was not recorded', () => {
    render(<Interval name="AUROC" guess={0.5} rows={[{ label: 'A', value: 0.7 }]}/>)
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('AUROC 0.700. No range was recorded.')
  })
})

describe('Tabs', () => {
  function Example() {
    const [tab, setTab] = useState('timeline')
    return <Tabs label="Record" value={tab} onChange={setTab} items={[['timeline', 'Timeline'], ['markers', 'Biomarkers'], ['twin', 'What if']]}/>
  }

  it('moves with the arrow keys and wraps around', async () => {
    render(<Example/>)
    await userEvent.tab()
    expect(document.activeElement.textContent).toBe('Timeline')
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Biomarkers')
    await userEvent.keyboard('{Home}{ArrowLeft}')
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('What if')
    expect(document.activeElement.textContent).toBe('What if')
  })

  it('uses links when each tab has its own address', () => {
    render(<MemoryRouter initialEntries={['/evidence/datasets']}><TabLinks label="Evidence" items={[['/evidence/reliability', 'Reliability'], ['/evidence/datasets', 'Datasets']]}/></MemoryRouter>)
    expect(screen.getByRole('link', { current: 'page' }).textContent).toBe('Datasets')
    expect(screen.getByRole('navigation', { name: 'Evidence' })).toBeTruthy()
  })
})

describe('Table', () => {
  it('names itself, keeps row headings, and repeats column names for stacked rows', () => {
    render(<Table caption="Scores by model" columns={['Model', { label: 'AUROC', number: true }]} rows={[['XGBoost', '0.720']]}/>)
    expect(screen.getByRole('table', { name: 'Scores by model' })).toBeTruthy()
    expect(screen.getByRole('rowheader').textContent).toBe('XGBoost')
    expect(screen.getByRole('cell').dataset.label).toBe('AUROC')
  })
})

describe('Tag', () => {
  it('shows the diagnosis as a word', () => {
    render(<><Tag diagnosis={1}/><Tag diagnosis={0}/></>)
    expect(screen.getByText("Alzheimer's").dataset.tone).toBe('case')
    expect(screen.getByText('Control').dataset.tone).toBe('control')
  })
})
