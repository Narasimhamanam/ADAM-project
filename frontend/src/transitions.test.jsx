// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import { queryClient } from './api/queryClient'
import { server } from './api/server'
import { fakeApi } from './test/api'

let reduced, transitions
const named = () => [...document.querySelectorAll('[style*="view-transition-name"]')].map(element => element.textContent)

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  reduced = false
  transitions = []
  vi.stubGlobal('matchMedia', query => ({ matches: query.includes('reduce') && reduced, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('scrollTo', vi.fn((_, y) => { window.scrollY = y }))
  vi.stubGlobal('fetch', fakeApi())
  // Records which elements are named before and after, as a browser would when it takes its pictures.
  document.startViewTransition = change => {
    const before = named()
    act(change)
    transitions.push({ before, after: named() })
    return { finished: Promise.resolve(), ready: Promise.resolve() }
  }
})
afterEach(() => { cleanup(); delete document.startViewTransition; queryClient.removeQueries({ queryKey: ['api'] }); server.reset(); vi.unstubAllGlobals() })

async function open(path) {
  render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={[path]}><App/></MemoryRouter></QueryClientProvider>)
  await screen.findByRole('heading', { level: 1 })
  return userEvent.setup()
}
const go = (user, name) => user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name }))

it('fades from one page to the next, and starts the next one at its top', async () => {
  const user = await open('/overview')
  window.scrollY = 700
  await go(user, 'Evidence')
  await screen.findByRole('heading', { name: 'How reliable are the models?' })
  expect(transitions).toHaveLength(1)
  expect(window.scrollY).toBe(0)
  expect(document.activeElement).toBe(screen.getByRole('main'))
})

it('changes at once for people who ask for less motion', async () => {
  reduced = true
  const user = await open('/overview')
  await go(user, 'Evidence')
  await screen.findByRole('heading', { name: 'How reliable are the models?' })
  expect(transitions).toHaveLength(0)
})

it('does not animate every letter typed into a filter', async () => {
  const user = await open('/patients')
  await screen.findByRole('list', { name: 'Participants' })
  await user.type(screen.getByLabelText('Participant or sample ID'), 'T-0')
  expect(transitions).toHaveLength(0)
})

it('grows the chosen participant into the title of the record', async () => {
  const user = await open('/patients')
  await user.click(await screen.findByRole('link', { name: /T-01/ }))
  await waitFor(() => expect(transitions).toHaveLength(1))
  expect(transitions[0]).toEqual({ before: ['T-01'], after: ['T-01'] })
  await waitFor(() => expect(named()).toEqual([]))
})

it('goes back to the same place in the list', async () => {
  const user = await open('/patients')
  const row = await screen.findByRole('link', { name: /T-01/ })
  window.scrollY = 420
  await user.click(row)
  await waitFor(() => expect(window.scrollY).toBe(0))
  await user.click(screen.getByRole('link', { name: 'All participants' }))
  await waitFor(() => expect(window.scrollY).toBe(420))
})
