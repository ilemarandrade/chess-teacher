import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { createBudget } from '../src/live/budget'
import type { TraceEvent, TraceSink } from '../src/live/trace-sink'
import type { LessonLlm } from '../src/llm'

const llm: LessonLlm = {
  async *stream() {},
  async classify() {
    return 'yes'
  },
}

function setup() {
  const recorded: { sessionId: string; events: TraceEvent[] }[] = []
  const sink: TraceSink = {
    async record(sessionId, events) {
      recorded.push({ sessionId, events })
    },
  }
  const budget = createBudget({ perIpPerDay: 10, globalPerDay: 100, cooldownMs: 60_000 })
  const content = { loadModules: () => [], loadModule: () => undefined, loadExam: () => [] }
  const app = createApp({
    llm,
    content,
    live: { issuer: { issue: async () => ({ token: 't', expiresAt: 'x' }) }, budget, maxSessionSeconds: 600, model: 'm', sink },
  })
  return { app, recorded, budget }
}
const post = (app: ReturnType<typeof setup>['app'], body: unknown) => request(app).post('/api/trace').send(body as object)
const events: TraceEvent[] = [
  { t: 1, type: 'transcript', role: 'student', text: 'hola' },
  { t: 2, type: 'tool_call', name: 'move', args: { san: 'e4' }, result: { ok: true, message: 'ok' } },
  { t: 3, type: 'usage', inputTokens: 10, outputTokens: 20, seconds: 5, costUsd: 0.01 },
]

describe('POST /api/trace', () => {
  it('forwards a valid batch to the sink', async () => {
    const { app, recorded } = setup()
    const res = await post(app, { sessionId: 'abc12345', events })
    expect(res.status).toBe(204)
    expect(recorded).toEqual([{ sessionId: 'abc12345', events }])
  })

  it.each([
    [{ sessionId: 'abc12345', events: [{ t: 1, type: 'nope' }] }],
    [{ sessionId: 'abc12345', events: [{ t: 1, type: 'transcript', role: 'student', text: 'x'.repeat(2001) }] }],
    [{ sessionId: 'abc12345', events: Array.from({ length: 201 }, (_, i) => ({ t: i, type: 'latency', ms: 1 })) }],
    [{ sessionId: 'x', events }],
    [{ events }],
  ])('400 and nothing forwarded for a malformed batch', async (body) => {
    const { app, recorded } = setup()
    expect((await post(app, body)).status).toBe(400)
    expect(recorded).toHaveLength(0)
  })

  it('413/400 for a body over 100 kB', async () => {
    const { app, recorded } = setup()
    const big = { sessionId: 'abc12345', events: [{ t: 1, type: 'transcript', role: 'tutor', text: 'y'.repeat(150_000) }] }
    expect([400, 413]).toContain((await post(app, big)).status)
    expect(recorded).toHaveLength(0)
  })

  it('a closed event for off_topic_limit puts the IP in cooldown; other reasons do not', async () => {
    const { app, budget } = setup()
    await post(app, { sessionId: 'abc12345', events: [{ t: 1, type: 'closed', reason: 'finished' }] })
    expect(budget.tryIssue('::ffff:127.0.0.1').ok || budget.tryIssue('127.0.0.1').ok).toBe(true)
    await post(app, { sessionId: 'abc12345', events: [{ t: 2, type: 'closed', reason: 'off_topic_limit' }] })
    const results = [budget.tryIssue('::ffff:127.0.0.1'), budget.tryIssue('127.0.0.1'), budget.tryIssue('::1')]
    expect(results.some((r) => !r.ok && r.reason === 'cooldown')).toBe(true)
  })
})
