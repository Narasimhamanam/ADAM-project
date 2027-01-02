// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { queryClient } from './api/queryClient'
import { server } from './api/server'
import { fakeApi, json } from './test/api'

function Address() { const { pathname, search } = useLocation(); return <output data-testid="address">{pathname + search}</output> }
const address = () => screen.getByTestId('address').textContent
const main = () => screen.getByRole('main')
function open(path) {
  render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={[path]}><App/><Address/></MemoryRouter></QueryClientProvider>)
  return userEvent.setup()
}

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('scrollTo', () => {})
  Element.prototype.scrollIntoView = () => {}
  vi.stubGlobal('fetch', fakeApi())
  sessionStorage.clear()
  localStorage.clear()
})
afterEach(() => { cleanup(); queryClient.removeQueries({ queryKey: ['api'] }); server.reset(); vi.unstubAllGlobals() })

describe('navigation', () => {
  it('has four destinations in one order', async () => {
    open('/overview')
    await screen.findByRole('heading', { level: 1 })
    const names = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link').map(link => link.textContent)
    expect(names).toEqual(['Overview', 'Participants', 'Evidence', 'AIRA'])
  })

  it.each([
    ['/reports', 'Participants', ['Records', 'Compare', 'Run a model', 'Reports'], 'Reports'],
    ['/evidence/medicines', 'Evidence', ['Reliability', 'Medicines and causes', 'Published research', 'Other cohorts', 'Datasets'], 'Medicines and causes'],
  ])('%s shows where you are', async (path, group, pages, current) => {
    open(path)
    const links = within(await screen.findByRole('navigation', { name: `${group} pages` })).getAllByRole('link')
    expect(links.map(link => link.textContent)).toEqual(pages)
    expect(links.find(link => link.getAttribute('aria-current') === 'page').textContent).toBe(current)
    expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { current: true }).textContent).toBe(group)
  })

  it('names each page in the browser tab', async () => {
    const user = open('/overview')
    await screen.findByRole('heading', { level: 1 })
    expect(document.title).toBe('Overview | ADAM-1 Enhanced')
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Evidence' }))
    await waitFor(() => expect(document.title).toBe('Reliability | ADAM-1 Enhanced'))
  })
})

describe('addresses', () => {
  it.each([
    ['/', '/overview'], ['/dashboard', '/overview'],
    ['/ml', '/analyze'], ['/models', '/analyze'], ['/shap', '/analyze'], ['/workflow', '/analyze'], ['/agents', '/analyze'],
    ['/alzheimer', '/patients'], ['/trajectory', '/patients'], ['/digital-twin', '/patients'], ['/research/longitudinal', '/patients'],
    ['/evidence', '/evidence/reliability'], ['/rigor', '/evidence/reliability'], ['/performance', '/evidence/reliability'],
    ['/research?tab=benchmarks', '/evidence/reliability'],
    ['/causal', '/evidence/medicines'],
    ['/cross-cohort', '/evidence/cohorts'], ['/multimodal-gate', '/evidence/cohorts'],
    ['/datasets', '/evidence/datasets'], ['/neuroimaging', '/evidence/datasets'], ['/research', '/evidence/datasets'],
    ['/research?tab=datasets', '/evidence/datasets'], ['/research?tab=linkage', '/evidence/datasets'],
    ['/literature', '/assistant'],
  ])('%s still opens %s', async (old, current) => {
    open(old)
    await waitFor(() => expect(address()).toBe(current))
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('says which address is missing instead of showing another page', async () => {
    open('/no-such-page')
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('There is no page at this address')
    expect(main().textContent).toContain('/no-such-page')
    expect(within(main()).getByRole('link', { name: 'Go to Overview' })).toBeTruthy()
  })
})

describe('with the API switched off', () => {
  beforeEach(() => { fetch.mockRejectedValue(new TypeError('Failed to fetch')) })

  it('still shows the main finding with both ranges', async () => {
    open('/overview')
    await screen.findByRole('heading', { level: 1 })
    for (const number of ['0.778', '0.680 to 0.875', '0.561', '0.474 to 0.647']) expect(main().textContent).toContain(number)
    expect(screen.getByRole('img', { name: /Guessing is 0.5, which is inside the range/ })).toBeTruthy()
  })

  it.each([
    ['/evidence/reliability', ['0.968', '0.822', '0.773']],
    ['/evidence/medicines', ['0.748', '0.750', 'PPI']],
    ['/evidence/reliability#log-ratio', ['Logistic regression, log-ratio', '0.749', '0.646', '+0.103', '0.012 to 0.217']],
    ['/evidence/published', ['5 of 8', 'Faecalibacterium']],
    ['/evidence/cohorts', ['0.561', 'AlzBiom', 'No detectable transfer']],
    ['/evidence/datasets', ['PRJNA529586', 'Duplicate sample ID rows']],
  ])('%s shows its recorded results', async (path, facts) => {
    open(path)
    await screen.findByRole('heading', { level: 1 })
    for (const fact of facts) expect(main().textContent).toContain(fact)
  })
})

describe('Participants', () => {
  it('filters the list, and the address keeps the filter', async () => {
    const user = open('/patients')
    const list = await screen.findByRole('list', { name: 'Participants' })
    expect(within(list).getAllByRole('link')).toHaveLength(3)
    await user.selectOptions(screen.getByLabelText('Recorded label'), 'case')
    await user.selectOptions(screen.getByLabelText('Visits'), 'many')
    expect(within(list).getAllByRole('link').map(link => link.textContent)).toEqual([expect.stringContaining('T-03')])
    expect(address()).toBe('/patients?label=case&visits=many')
  })

  it('says so when nothing matches, and offers a way back', async () => {
    const user = open('/patients?q=zzz')
    expect(await screen.findByText('No participant matches these filters.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(within(screen.getByRole('list', { name: 'Participants' })).getAllByRole('link')).toHaveLength(3)
  })

  it('opens a record at its latest visit with the limits stated once', async () => {
    const user = open('/patients')
    await user.click(await screen.findByRole('link', { name: /T-01/ }))
    expect(address()).toContain('participant=T-01')
    expect(await screen.findByRole('heading', { level: 2, name: 'T-01' })).toBeTruthy()
    expect(await screen.findByRole('heading', { level: 3, name: 'Day 90, sample S3' })).toBeTruthy()
    expect(main().textContent.match(/not a forecast/g)).toHaveLength(1)
    expect(main().textContent).toContain('This model never saw this participant')
  })

  it('compares recorded values and never fills a gap', async () => {
    open('/patients?participant=T-01&visit=S3')
    const changes = await screen.findByRole('table', { name: /Changes since day 45/ })
    const frailty = within(changes).getByRole('row', { name: /frailty/i })
    expect(within(frailty).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['Not recorded', '6', 'Not comparable'])
  })

  it('shows the history up to a chosen day', async () => {
    const user = open('/patients?participant=T-01')
    await user.click(await screen.findByText('Show the history up to a certain day'))
    await user.type(screen.getByLabelText('Last day to include'), '50')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    await waitFor(() => expect(main().textContent).toContain('1 later visit is hidden'))
    expect(address()).toContain('until=50')
    expect(screen.getByRole('heading', { level: 3, name: 'Day 45, sample S2' })).toBeTruthy()
  })

  it('keeps visits on screen when the extra profile fails', async () => {
    const api = fakeApi()
    fetch.mockImplementation((url, options) => String(url).includes('digital-twin') ? Promise.resolve(json({ detail: 'broken' }, 400)) : api(url, options))
    open('/patients?participant=T-01')
    expect(await screen.findByRole('heading', { level: 3, name: 'Day 90, sample S3' })).toBeTruthy()
  })

  it('compares participants', async () => {
    open('/patients/compare?ids=T-01,T-03')
    const table = await screen.findByRole('table', { name: 'Recorded follow-up' })
    expect(within(table).getAllByRole('rowheader').map(cell => cell.textContent)).toEqual(['T-01', 'T-03'])
  })
})

describe('Reports', () => {
  it('shows three scores, says there is no range, and says the model knew this person', async () => {
    open('/reports?sample=S1')
    expect(await screen.findByRole('heading', { level: 2, name: 'Sample S1' })).toBeTruthy()
    const scores = await screen.findByRole('table', { name: 'Model scores' })
    expect(within(scores).getAllByRole('rowheader').map(cell => cell.textContent)).toEqual(['XGBoost', 'Random forest', 'Logistic regression'])
    expect(scores.textContent).toContain('18%')
    expect(main().textContent).toContain('No range exists for a single score')
    expect(main().textContent).toContain('already contained samples from this participant')
  })

  it('names a sample that does not exist', async () => {
    open('/reports?sample=NOPE1')
    expect((await screen.findByRole('alert')).textContent).toContain('There is no sample called NOPE1')
  })
})

describe('Run a model', () => {
  it('reports a reply without a score instead of reading it as Control', async () => {
    const answer = fakeApi()
    vi.stubGlobal('fetch', vi.fn((url, options) => String(url).includes('/ml/predict')
      ? Promise.resolve(json({ model_name: 'xgboost', sample_id: 'S1', alzheimers_risk_probability: null })) : answer(url, options)))
    const user = open('/analyze')
    await user.selectOptions(await screen.findByLabelText('Model'), 'xgboost')
    await user.type(screen.getByRole('combobox', { name: 'Sample' }), 's1')
    await user.click(await screen.findByRole('option', { name: /^S1/ }))
    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect((await screen.findByRole('alert')).textContent).toContain('The model finished without a score.')
    expect(main().textContent).not.toContain('reads as')
  })

  it('runs the workflow on a searched sample and names the evaluation', async () => {
    const user = open('/analyze')
    expect((await screen.findByLabelText('Model')).value).toBe('adam_workflow')
    await user.type(screen.getByRole('combobox', { name: 'Sample' }), 's1')
    await user.click(await screen.findByRole('option', { name: /S1/ }))
    await user.click(screen.getByRole('button', { name: 'Run' }))
    const result = await screen.findByRole('region', { name: 'Result' })
    await within(result).findByText('18%')
    expect(result.textContent).toContain('kept out of the data this model was fitted on')
    expect(result.textContent).toContain('No language model was used')
  })
})
