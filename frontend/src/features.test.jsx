// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { queryClient } from './api/queryClient'
import { server } from './api/server'
import { find } from './components/search/results'
import { GLOSSARY } from './content/glossary'
import { fakeApi, json } from './test/api'

function Address() { const { pathname, search, hash } = useLocation(); return <output data-testid="address">{pathname + search + hash}</output> }
const address = () => screen.getByTestId('address').textContent

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('scrollTo', () => {})
  Element.prototype.scrollIntoView = () => {}
  // jsdom has no modal dialogs, and cannot measure anything.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new Event('close')) }
  vi.stubGlobal('fetch', fakeApi())
  localStorage.clear(); sessionStorage.clear()
})
afterEach(() => { cleanup(); queryClient.removeQueries({ queryKey: ['api'] }); server.reset(); vi.unstubAllGlobals() })

async function open(path) {
  const view = render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={[path]}><App/><Address/></MemoryRouter></QueryClientProvider>)
  await screen.findByRole('heading', { level: 1 })
  return Object.assign(userEvent.setup(), view)
}

describe('search', () => {
  const search = async user => { await user.keyboard('{Control>}k{/Control}'); return screen.findByRole('combobox', { name: 'Search the site' }) }
  const found = group => within(screen.getByRole('group', { name: group })).getAllByRole('option').map(option => option.textContent)

  it('opens with Ctrl K and goes to a page, by keyboard alone', async () => {
    const user = await open('/overview')
    await search(user)
    await user.keyboard('published{Enter}')
    await waitFor(() => expect(address()).toBe('/evidence/published'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('opens from the header, and closes again', async () => {
    const user = await open('/overview')
    await user.click(screen.getByRole('button', { name: /^Search/ }))
    await screen.findByRole('combobox', { name: 'Search the site' })
    await user.click(screen.getByRole('button', { name: 'Close search' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('finds a visit by its sample', async () => {
    const user = await open('/overview')
    await search(user)
    await user.keyboard('S5')
    await waitFor(() => expect(found('Participants and samples')[0]).toContain('S5'))
    await user.keyboard('{Enter}')
    await waitFor(() => expect(address()).toBe('/patients?participant=T-03&visit=S5'))
  })
  it('lists IDs in number order, whole matches first', async () => {
    const people = [{ subject_id: 'P-10', sample_ids: ['S10', 'S2'], observation_count: 2 }, { subject_id: 'P-9', sample_ids: ['S1'], observation_count: 1 }]
    expect(find('s', { subjects: people }).find(({ name }) => name.startsWith('Part')).items.map(({ name }) => name)).toEqual(['S1', 'S2', 'S10'])
    expect(find('p-', { subjects: people }).find(({ name }) => name.startsWith('Part')).items.map(({ name }) => name)).toEqual(['P-9', 'P-10'])
  })
  it('puts a name that matches above a page that only mentions the word', () => {
    expect(find('calibration').map(({ name }) => name)).toEqual(['Terms', 'Pages', 'Published research'])
  })
  it('explains a term', async () => {
    const user = await open('/overview')
    await search(user)
    await user.keyboard('auroc')
    expect(found('Terms')[0]).toContain(GLOSSARY.auroc.meaning)
    await user.keyboard('{Enter}')
    await waitFor(() => expect(address()).toBe('/glossary#auroc'))
  })
  it('hands anything else to AIRA, without sending it', async () => {
    const user = await open('/overview')
    await search(user)
    await user.keyboard('butyrate in mice{Enter}')
    await waitFor(() => expect(screen.getByLabelText('Your question').value).toBe('butyrate in mice'))
    expect(fetch.mock.calls.some(([url]) => String(url).includes('/ai/answers'))).toBe(false)
  })
})

describe('recently viewed', () => {
  it('lists the last five participants, newest first, on this device only', async () => {
    localStorage.setItem('adam-recent', JSON.stringify(['T-02', 'A', 'B', 'C', 'D']))
    const first = await open('/patients?participant=T-01')
    await screen.findByText('A record of the past, not a forecast')
    expect(JSON.parse(localStorage.getItem('adam-recent'))).toEqual(['T-01', 'T-02', 'A', 'B', 'C'])
    first.unmount()
    const user = await open('/patients')
    const list = await screen.findByRole('list', { name: 'Recently viewed' })
    expect(within(list).getAllByRole('link').map(link => link.textContent)).toEqual(['T-01', 'T-02', 'A', 'B', 'C'])
    await user.click(screen.getByRole('button', { name: 'Clear recently viewed' }))
    expect(screen.queryByRole('list', { name: 'Recently viewed' })).toBeNull()
    expect(localStorage.getItem('adam-recent')).toBeNull()
  })
  it('leaves out a participant that does not exist', async () => {
    fetch.mockImplementation(async () => json({ detail: 'No such subject' }, 404))
    await open('/patients?participant=NOPE')
    await screen.findByText('There is no participant called NOPE')
    expect(localStorage.getItem('adam-recent')).toBeNull()
  })
  it('survives a damaged record', async () => {
    localStorage.setItem('adam-recent', '{not json')
    await open('/patients')
    expect(screen.queryByRole('list', { name: 'Recently viewed' })).toBeNull()
  })
})

describe('AIRA keeps the conversation', () => {
  const answer = { answer: 'A made-up answer.', sources: [], followups: [] }
  it('through a reload, until it is cleared', async () => {
    const api = fetch.getMockImplementation()
    fetch.mockImplementation((url, options) => String(url).endsWith('/ai/answers/stream') ? Promise.resolve(new Response(JSON.stringify({ result: answer }) + '\n')) : api(url, options))
    const first = await open('/assistant')
    await first.type(screen.getByLabelText('Your question'), 'butyrate{Enter}')
    await screen.findByText('A made-up answer.')
    first.unmount()
    const user = await open('/assistant')
    expect(screen.getByText('A made-up answer.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    user.unmount()
    await open('/assistant')
    expect(screen.queryByText('A made-up answer.')).toBeNull()
  })
})

describe('a view can be shared', () => {
  it('opens with the same measure drawn, and copies its address', async () => {
    const user = await open('/patients?participant=T-01&measure=diversity')
    expect((await screen.findByLabelText('Show over time')).value).toBe('diversity')
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByRole('button', { name: 'Link copied' })).toBeTruthy()
  })
})

it('explains a term where it is used', async () => {
  await open('/overview')
  const term = screen.getByRole('button', { name: 'AUROC' })
  expect(document.getElementById(term.getAttribute('popovertarget')).textContent).toContain(GLOSSARY.auroc.meaning)
})
it('lists every term on one page', async () => {
  await open('/glossary')
  for (const { name } of Object.values(GLOSSARY)) expect(screen.getByText(name)).toBeTruthy()
})
