import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from './queryClient'
import { request } from './http'
import { server } from './server'

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const samples = { queryKey: ['samples'], queryFn: () => request('/ml/samples') }

let client
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('fetch', vi.fn()); server.reset(); client = createQueryClient() })
afterEach(() => { client.clear(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('query client', () => {
  it('asks the server once when two pages need the same data', async () => {
    fetch.mockImplementation(async () => json([1]))
    const both = Promise.all([client.fetchQuery(samples), client.fetchQuery(samples)])
    await vi.advanceTimersByTimeAsync(100)
    expect(await both).toEqual([[1], [1]])
    expect(await client.fetchQuery(samples)).toEqual([1])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps trying through a minute-long wake-up', async () => {
    const start = Date.now()
    fetch.mockImplementation(async () => { if (Date.now() - start < 60_000) throw new TypeError('Failed to fetch'); return json(['DC001']) })
    const result = client.fetchQuery(samples)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(server.get()).toBe('waking')
    await vi.advanceTimersByTimeAsync(80_000)
    expect(await result).toEqual(['DC001'])
    expect(server.get()).toBe('ready')
  })

  it('says the server is down when it never answers', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    const result = client.fetchQuery(samples).catch(e => e)
    await vi.advanceTimersByTimeAsync(200_000)
    expect((await result).unreachable).toBe(true)
    expect(server.get()).toBe('down')
  })

  it('does not repeat a request that the server refused', async () => {
    fetch.mockResolvedValue(json({ detail: 'Sample not found' }, 404))
    const result = client.fetchQuery(samples).catch(e => e)
    await vi.runAllTimersAsync()
    expect((await result).status).toBe(404)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
