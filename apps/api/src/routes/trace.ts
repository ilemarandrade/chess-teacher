import { Router } from 'express'
import { z } from 'zod'
import type { Budget } from '../live/budget'
import type { TraceSink } from '../live/trace-sink'

const result = z.object({ ok: z.boolean(), message: z.string().max(500) })
const Event = z.intersection(
  z.object({ t: z.number() }),
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('transcript'), role: z.enum(['student', 'tutor']), text: z.string().max(2000) }),
    z.object({ type: z.literal('tool_call'), name: z.string().max(40), args: z.record(z.string(), z.unknown()), result }),
    z.object({ type: z.literal('strike'), count: z.number().int().min(0).max(10) }),
    z.object({ type: z.literal('closed'), reason: z.enum(['finished', 'off_topic_limit', 'time_limit', 'hangup', 'error']) }),
    z.object({
      type: z.literal('usage'),
      inputTokens: z.number().min(0),
      outputTokens: z.number().min(0),
      seconds: z.number().min(0),
      costUsd: z.number().min(0),
    }),
    z.object({ type: z.literal('latency'), ms: z.number().min(0) }),
  ]),
)
const Body = z.object({ sessionId: z.string().min(8).max(64), events: z.array(Event).max(200) })

// POST /api/trace → the browser reports what happened in a live call (text only). A call closed
// for repeated off-topic questions also puts that visitor in cooldown.
export function traceRouter(sink: TraceSink, budget: Budget) {
  const router = Router()
  router.post('/trace', async (req, res) => {
    const parsed = Body.safeParse(req.body)
    if (!parsed.success) return void res.status(400).json({ error: 'invalid body' })
    const { sessionId, events } = parsed.data
    if (events.some((e) => e.type === 'closed' && e.reason === 'off_topic_limit')) budget.markAbuse(req.ip ?? 'unknown')
    await sink.record(sessionId, events as Parameters<TraceSink['record']>[1])
    res.status(204).end()
  })
  return router
}
