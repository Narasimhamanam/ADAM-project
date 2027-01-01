import React, { useSyncExternalStore } from 'react'
import { queryClient } from '../../api/queryClient'
import { request } from '../../api/http'
import { server } from '../../api/server'

const retry = () => request('/health/live')
  .then(() => queryClient.refetchQueries({ predicate: query => query.state.status === 'error' }))
  .catch(() => {})

/** Shown only while live data is missing. Recorded results never depend on the server. */
export default function ServerNotice() {
  const status = useSyncExternalStore(server.subscribe, server.get)
  return <div role="status" className="server-notice-area print:hidden">
    {status === 'waking' && <p className="server-notice">The server is waking up. This usually takes about a minute. Recorded results are ready now, and participant records will appear on their own.</p>}
    {status === 'down' && <p className="server-notice">The server is not answering, so participant records and AIRA are unavailable. Recorded results still work.
      {' '}<button type="button" onClick={retry}>Try again</button></p>}
  </div>
}
