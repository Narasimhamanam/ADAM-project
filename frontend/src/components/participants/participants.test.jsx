// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Measurements from './Measurements'
import VisitChart from './VisitChart'
import Visits from './Visits'
import { changeBetween, visitsOf } from './visits'

afterEach(cleanup)

// A made-up person. The first visit has no frailty value, although the model was given 0 for it.
const observation = (id, day, score, frailty) => ({ sample_id: id, study_day: day, ad_probability: score, sample_date: null,
  clinical_features: { age: 80, clinical_frailty_scale: frailty ?? 0 }, diversity_metrics: { shannon_index: 2 + day / 100 },
  key_species_abundance: { 'Example species': day / 10 }, shap_explanation: { top_features: [] } })
const history = { subject_id: 'TEST-1', baseline_day: 0,
  observations: [observation('T1', 0, .2, null), observation('T2', 30, .6, 4), observation('T3', 90, .4, 5)],
  history: { longest_gap_days: 60, later_samples_excluded: 0, microbiome_taxa_total: 940, observations: [
    { clinical_values: {}, microbiome_taxa_recorded: 940 }, { clinical_values: { clinical_frailty_scale: 4, ppi: 1 }, microbiome_taxa_recorded: 940 },
    { clinical_values: { clinical_frailty_scale: 5, ppi: 0 }, microbiome_taxa_recorded: 940 }] } }
const show = (element, address = '/') => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[address]}>{element}</MemoryRouter></QueryClientProvider>)

describe('visits', () => {
  it('takes health values from the record and keeps the gaps', () => {
    expect(visitsOf(history).map(({ clinical }) => clinical.clinical_frailty_scale)).toEqual([undefined, 4, 5])
  })

  it('compares two visits only when both have a value', () => {
    expect(changeBetween(.2, .6)).toBe(.4)
    expect(changeBetween(null, 4)).toBeNull()
    expect(changeBetween(4, undefined)).toBeNull()
  })

  it('opens the latest visit, and the one in the address', () => {
    show(<Visits history={history}/>)
    expect(document.querySelector('.visit-list [aria-current]').textContent).toContain('Day 90')
    cleanup()
    show(<Visits history={history}/>, '/?visit=T2')
    expect(document.querySelector('.visit-list [aria-current]').textContent).toContain('Day 30')
  })

  it('draws only the visits that have the chosen value', () => {
    show(<Visits history={history}/>, '/?measure=frailty')
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Clinical frailty scale by study day: day 30, 4; day 90, 5')
  })

  it('explains an impossible last day instead of sending it', async () => {
    show(<Visits history={{ ...history, baseline_day: 5 }}/>)
    const field = screen.getByLabelText('Last day to include')
    await userEvent.type(field, '2')
    fireEvent.submit(field.closest('form'))
    expect(screen.getByText('The first visit was on day 5.')).toBeTruthy()
    await userEvent.clear(field)
    await userEvent.type(field, '1.5')
    fireEvent.submit(field.closest('form'))
    expect(screen.getByText('Enter a whole number of days.')).toBeTruthy()
  })
})

describe('the chart', () => {
  const points = [{ id: 'T1', x: 0, y: .2 }, { id: 'T2', x: 30, y: .6 }, { id: 'T3', x: 90, y: .4 }]
  const percent = value => `${Math.round(value * 100)}%`

  it('spaces visits by day, not evenly', () => {
    render(<VisitChart label="Score" points={points} format={percent} max={1} selected="T3" onSelect={() => {}}/>)
    const [first, second, third] = [...document.querySelectorAll('.chart-dot')].map(dot => Number(dot.getAttribute('cx')))
    expect((second - first) / (third - first)).toBeCloseTo(30 / 90)
  })

  it('selects the nearest visit, wherever the press lands', () => {
    const select = vi.fn()
    render(<VisitChart label="Score" points={points} format={percent} max={1} selected="T3" onSelect={select}/>)
    fireEvent.click(document.querySelector('.visit-chart'), { clientX: 250 })
    expect(select).toHaveBeenCalledWith('T2')
  })
})

describe('measurements', () => {
  it('writes "Not recorded" for a gap, never 0', () => {
    show(<Measurements history={history} profile={{ isPending: false, data: { clinical_matches: [] } }}/>)
    const row = within(screen.getByRole('table', { name: 'Health' })).getByRole('rowheader', { name: 'Clinical frailty scale' }).closest('tr')
    const cells = within(row).getAllByRole('cell').map(cell => cell.textContent)
    expect(cells[0]).toMatch(/not recorded/i)
    expect(cells.slice(1)).toEqual(['4', '5'])
  })
})
