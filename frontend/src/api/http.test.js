import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { request, send } from './http'
import { server } from './server'

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

beforeEach(() => { vi.stubGlobal('fetch', vi.fn()); server.reset() })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('request', () => {
  it('sends a body as JSON and returns the parsed reply', async () => {
    fetch.mockResolvedValue(json({ ok: 1 }))
    expect(await request('/ml/predict', { body: { sample_id: 'DC001' } })).toEqual({ ok: 1 })
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/ml/predict')
    expect(options).toMatchObject({ method: 'POST', body: '{"sample_id":"DC001"}', headers: { 'Content-Type': 'application/json' } })
  })

  it('keeps the status so pages can tell "not found" from "unavailable"', async () => {
    fetch.mockResolvedValue(json({ detail: 'Sample not found' }, 404))
    const error = await request('/samples/NOPE').catch(e => e)
    expect(error).toMatchObject({ status: 404, message: 'Sample not found', unreachable: false })
  })

  it('shows readable text when the server returns a list of validation errors', async () => {
    fetch.mockResolvedValue(json({ detail: [{ msg: 'Field required' }] }, 422))
    await expect(request('/ml/predict', { body: {} })).rejects.toThrow('Field required')
  })

  it('treats a gateway page as a server that is not up yet', async () => {
    fetch.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502, headers: { 'content-type': 'text/html' } }))
    expect(await request('/health').catch(e => e)).toMatchObject({ unreachable: true })
  })

  it('treats a 503 that the application itself sent as an answer', async () => {
    fetch.mockResolvedValue(json({ detail: 'Index unavailable' }, 503))
    expect(await request('/x').catch(e => e)).toMatchObject({ unreachable: false, message: 'Index unavailable' })
  })

  it('does not report a cancelled request as a server problem', async () => {
    fetch.mockImplementation((_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))))
    const controller = new AbortController()
    const pending = request('/samples/DC001', { signal: controller.signal }).catch(e => e)
    controller.abort()
    expect((await pending).name).toBe('AbortError')
    expect(server.get()).toBe('ready')
  })

  it('lets Stop end an answer that is still streaming', async () => {
    let signal
    fetch.mockImplementation(async (_, options) => { signal = options.signal; return json({}) })
    const controller = new AbortController()
    await send('/ai/answers/stream', { body: {}, signal: controller.signal })
    controller.abort()
    expect(signal.aborted).toBe(true)
  })
})

describe('server status', () => {
  it('says the server is waking when the first reply takes over three seconds', async () => {
    vi.useFakeTimers()
    let answer
    fetch.mockReturnValue(new Promise(resolve => { answer = resolve }))
    const pending = request('/ml/samples')
    await vi.advanceTimersByTimeAsync(2900)
    expect(server.get()).toBe('ready')
    await vi.advanceTimersByTimeAsync(200)
    expect(server.get()).toBe('waking')
    answer(json([]))
    await pending
    expect(server.get()).toBe('ready')
  })

  it('does not say so for slow work on a server that answered recently', async () => {
    vi.useFakeTimers()
    fetch.mockResolvedValueOnce(json({}))
    await request('/health/live')
    fetch.mockReturnValue(new Promise(() => {}))
    request('/ai/literature/search').catch(() => {})
    await vi.advanceTimersByTimeAsync(10_000)
    expect(server.get()).toBe('ready')
  })
})
