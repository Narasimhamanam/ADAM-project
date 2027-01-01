import { QueryCache, QueryClient } from '@tanstack/react-query'
import { request } from './http'
import { server } from './server'

const MINUTE = 60_000
const ATTEMPTS = 9 // 2 + 4 + 8 + 15 × 6 seconds of waiting: longer than a cold start

export const createQueryClient = () => new QueryClient({
  queryCache: new QueryCache({ onError: error => { if (error.unreachable) server.gaveUp() } }),
  defaultOptions: { queries: {
    staleTime: 5 * MINUTE,
    gcTime: 30 * MINUTE,
    refetchOnWindowFocus: false,
    networkMode: 'always', // let a request fail and say why, instead of waiting in silence
    retry: (failures, error) => Boolean(error.unreachable) && failures < ATTEMPTS,
    retryDelay: failures => Math.min(2000 * 2 ** failures, 15_000),
  } },
})

export const queryClient = createQueryClient()

/**
 * Once the server is down, look again every 15 seconds and whenever the tab is opened.
 * When it answers, repeat what failed. Nothing is polled while the server is fine.
 */
export function watchServer(client = queryClient) {
  let timer
  const look = () => {
    if (server.get() !== 'down' || document.hidden) return
    request('/health/live').catch(() => {})
  }
  const changed = () => {
    clearInterval(timer)
    if (server.get() === 'down') timer = setInterval(look, 15_000)
    if (server.get() === 'ready') client.refetchQueries({ predicate: query => query.state.status === 'error' && query.state.error?.unreachable })
  }
  const stop = server.subscribe(changed)
  document.addEventListener('visibilitychange', look)
  return () => { clearInterval(timer); stop(); document.removeEventListener('visibilitychange', look) }
}
