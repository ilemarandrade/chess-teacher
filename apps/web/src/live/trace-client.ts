import { BASE } from '../api/client'
import type { TraceEvent } from './types'

const MAX_EVENTS = 200 // the API rejects bigger batches

/** Fire-and-forget: a tracing problem must never affect the call, so this never throws. */
export async function postTrace(sessionId: string, events: TraceEvent[]): Promise<void> {
  for (let i = 0; i < events.length; i += MAX_EVENTS) {
    try {
      await fetch(`${BASE}/api/trace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, events: events.slice(i, i + MAX_EVENTS) }),
        keepalive: true,
      })
    } catch {
      // ignored on purpose
    }
  }
}
