// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { queryClient } from './api/queryClient'
import { server } from './api/server'
import { ThemeProvider } from './context/ThemeContext'

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

function Address() { return <output data-testid="address">{useLocation().pathname}</output> }
function open(path) {
  return render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={[path]}><ThemeProvider>
    <App/><Address/></ThemeProvider></MemoryRouter></QueryClientProvider>)
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('fetch', vi.fn(async url => String(url).includes('/trajectory/subjects') ? json({ subjects: [] }) : json([])))
})
afterEach(() => { cleanup(); queryClient.removeQueries({ queryKey: ['api'] }); server.reset(); vi.unstubAllGlobals() })

describe('addresses', () => {
  it.each([
    ['/', '/overview'],
    ['/dashboard', '/overview'],
    ['/ml', '/analyze'],
    ['/models', '/analyze'],
    ['/shap', '/analyze'],
    ['/workflow', '/analyze'],
    ['/agents', '/analyze'],
    ['/alzheimer', '/patients'],
    ['/trajectory', '/patients'],
    ['/digital-twin', '/patients'],
    ['/datasets', '/research'],
    ['/cross-cohort', '/research'],
    ['/performance', '/research'],
    ['/neuroimaging', '/research'],
    ['/multimodal-gate', '/research'],
    ['/literature', '/reports'],
  ])('%s still opens %s', async (old, current) => {
    open(old)
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe(current))
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
  })
})

describe('with the API switched off', () => {
  it('still shows the main finding on Overview', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    open('/overview')
    await screen.findByRole('heading', { level: 1 })
    const text = document.querySelector('main').textContent
    expect(text).toContain('0.778')
    expect(text).toContain('0.561')
    expect(text).not.toMatch(/Loading|Unavailable/)
  })
})
