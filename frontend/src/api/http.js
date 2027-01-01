import { server } from './server'

const BASE = `${import.meta.env.VITE_API_URL || ''}/api`
const SLOW_MS = 3000
// Longer than the free server needs to wake, because the host may hold the connection open meanwhile.
const TIMEOUT_MS = 90_000

export const apiUrl = path => BASE + path

export class ApiError extends Error {
  /** status is missing when nothing answered. unreachable is true when trying again may help. */
  constructor(message, { status, unreachable = false } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.unreachable = unreachable
  }
}

// FastAPI sends a string, or a list of field errors for invalid input.
const readable = detail =>
  Array.isArray(detail) ? detail.map(item => item.msg).filter(Boolean).join('. ') : typeof detail === 'string' ? detail : ''

/** Fetch from the API and return the raw Response. Throws ApiError unless the status is 2xx. */
export async function send(path, { method, body, signal, timeout = TIMEOUT_MS } = {}) {
  const controller = new AbortController()
  const cancel = () => controller.abort(signal.reason)
  if (signal?.aborted) cancel()
  // Kept after the reply starts, so that Stop also ends an answer that is still streaming.
  signal?.addEventListener('abort', cancel, { once: true })
  const slow = setTimeout(server.slow, SLOW_MS)
  const limit = setTimeout(() => controller.abort(new DOMException('No reply', 'TimeoutError')), timeout)
  try {
    const response = await fetch(apiUrl(path), {
      method: method || (body ? 'POST' : 'GET'),
      headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: controller.signal,
    })
    if (response.ok) { server.answered(); return response }
    const data = await response.json().catch(() => null)
    // Without a JSON body, a gateway error comes from the host in front of a server that is still starting.
    if (!data && [502, 503, 504].includes(response.status)) throw new TypeError('No application behind the gateway')
    server.answered()
    throw new ApiError(readable(data?.detail) || `The server replied with status ${response.status}.`, { status: response.status })
  } catch (error) {
    if (error instanceof ApiError || signal?.aborted) throw error
    server.unreachable()
    throw new ApiError(navigator.onLine === false ? 'You are offline.' : 'The server did not answer.', { unreachable: true })
  } finally {
    clearTimeout(slow)
    clearTimeout(limit)
  }
}

export const request = (path, options) => send(path, options).then(response => response.json())
