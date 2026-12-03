import path from 'node:path'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { createContentLoader } from '../src/content/loader'
import type { LessonLlm } from '../src/llm'

const llm: LessonLlm = {
  async *stream() {
    yield 'Hola.'
  },
  async classify() {
    return 'yes'
  },
}
const app = createApp({ llm, content: createContentLoader(path.join(__dirname, 'fixtures/content')) })
const valid = { lang: 'es', name: 'Ana', moduleId: 'sample', segmentIdx: 0, phase: 'greet' }
const post = (body: object) => request(app).post('/api/lesson/step').send(body)

describe('POST /api/lesson/step', () => {
  it('streams SSE events ending with done', async () => {
    const res = await post(valid)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/event-stream')
    const events = res.text.split('\n\n').filter(Boolean).map((b) => JSON.parse(b.replace(/^data: /, '')))
    expect(events.at(-1)).toEqual({ type: 'done', segmentIdx: 0, phase: 'narrate' })
  })

  it('accepts the previous explanation, but caps its length', async () => {
    expect((await post({ ...valid, previous: 'x'.repeat(1500) })).status).toBe(200)
    expect((await post({ ...valid, previous: 'x'.repeat(1501) })).status).toBe(400)
  })

  it('400 for unknown module', async () => {
    expect((await post({ ...valid, moduleId: 'nope' })).status).toBe(400)
  })

  it('400 for malformed body (missing phase)', async () => {
    const { phase, ...rest } = valid
    void phase
    expect((await post(rest)).status).toBe(400)
  })

  it('400 for segmentIdx out of range', async () => {
    expect((await post({ ...valid, segmentIdx: 99 })).status).toBe(400)
  })
})
