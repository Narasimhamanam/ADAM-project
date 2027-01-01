// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { queryClient } from '../api/queryClient'
import { fakeApi } from '../test/api'

let say, end
const result = { answer: 'Lower butyrate went with more amyloid. [1]', sources: [{ chunk_id: 'c1', title: 'Made-up paper', claim: 'A made-up passage.', source_id: 'X1' }], followups: [] }

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('scrollTo', () => {})
  Element.prototype.scrollIntoView = () => {}
  const api = fakeApi()
  vi.stubGlobal('fetch', vi.fn((url, options) => String(url).endsWith('/ai/answers/stream')
    ? Promise.resolve(new Response(new ReadableStream({ start(stream) { say = event => act(async () => { stream.enqueue(new TextEncoder().encode(JSON.stringify(event) + '\n')) }); end = () => stream.close() } })))
    : api(url, options)))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

async function ask(question = 'butyrate') {
  render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={['/assistant']}><App/></MemoryRouter></QueryClientProvider>)
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Your question'), `${question}{Enter}`)
  return user
}
const stages = () => within(screen.getByRole('list', { name: 'Progress' })).getAllByRole('listitem').map(item => [item.textContent, item.dataset.state])

it('lists the stages the server reports, and only those', async () => {
  await ask()
  await waitFor(() => expect(stages()).toEqual([['Contacting the evidence service', 'current']]))
  await say({ phase: 'Searching literature' })
  expect(stages()).toEqual([['Contacting the evidence service', 'done'], ['Searching literature', 'current']])
  await say({ phase: 'Writing answer' })
  expect(stages().at(-1)).toEqual(['Writing answer', 'current'])
  await say({ result }); end()
  expect(await screen.findByText('A made-up passage.')).toBeTruthy()
  expect(screen.queryByRole('list', { name: 'Progress' })).toBeNull()
  expect(screen.getByText('Answer ready.')).toBeTruthy()
})

it('confirms a copied answer on the button itself', async () => {
  const user = await ask()
  await waitFor(() => say({ result })); end()
  await user.click(await screen.findByRole('button', { name: 'Copy answer' }))
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy()
  expect(await navigator.clipboard.readText()).toContain('[1] Made-up paper')
})
