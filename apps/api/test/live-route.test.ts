import path from 'node:path'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { createContentLoader } from '../src/content/loader'
import { createBudget } from '../src/live/budget'
import type { TokenIssuer } from '../src/live/token-issuer'
import type { LessonLlm } from '../src/llm'

const llm: LessonLlm = {
  async *stream() {},
  async classify() {
    return 'yes'
  },
}
const content = createContentLoader(path.join(__dirname, 'fixtures/content'))

function setup(budgetOpts: Partial<Parameters<typeof createBudget>[0]> = {}) {
  const issued: { instructions: string; lang: string }[] = []
  const issuer: TokenIssuer = {
    async issue(config) {
      issued.push(config)
      return { token: 'ephemeral-abc', expiresAt: '2026-12-03T10:30:00.000Z' }
    },
  }
  const budget = createBudget({ perIpPerDay: 10, globalPerDay: 100, cooldownMs: 1000, ...budgetOpts })
  const app = createApp({ llm, content, live: { issuer, budget, maxSessionSeconds: 600, model: 'gemini-4-live' } })
  return { app, issued }
}
const valid = { lang: 'es', name: 'Ana', moduleId: 'sample' }

describe('POST /api/live/token', () => {
  it('returns the ephemeral token, the public segments and the limits', async () => {
    const { app } = setup()
    const res = await request(app).post('/api/live/token').send(valid)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ token: 'ephemeral-abc', model: 'gemini-4-live', maxSessionSeconds: 600 })
    expect(res.body.segments).toEqual([{ index: 0 }, { index: 1, board: expect.objectContaining({ moves: ['e4', 'e5'] }) }])
  })

  it('builds the instructions from the module and never sends them to the browser', async () => {
    const { app, issued } = setup()
    const res = await request(app).post('/api/live/token').send(valid)
    expect(issued[0].lang).toBe('es')
    expect(issued[0].instructions).toContain('Este es el segundo segmento con tablero.')
    expect(JSON.stringify(res.body)).not.toContain('Este es el segundo segmento')
  })

  it.each([
    [{ ...valid, moduleId: 'nope' }],
    [{ ...valid, name: '' }],
    [{ ...valid, name: 'x'.repeat(61) }],
    [{ ...valid, lang: 'fr' }],
    [{ lang: 'es' }],
  ])('400 for an invalid body: %j', async (body) => {
    const { app, issued } = setup()
    expect((await request(app).post('/api/live/token').send(body)).status).toBe(400)
    expect(issued).toHaveLength(0)
  })

  it('429 with the reason when the budget says no, and no token is issued', async () => {
    const { app, issued } = setup({ perIpPerDay: 1 })
    expect((await request(app).post('/api/live/token').send(valid)).status).toBe(200)
    const res = await request(app).post('/api/live/token').send(valid)
    expect(res.status).toBe(429)
    expect(res.body).toEqual({ error: 'limit', reason: 'ip_limit' })
    expect(issued).toHaveLength(1)
  })

  it('502 without leaking details when the provider fails', async () => {
    const issuer: TokenIssuer = {
      async issue() {
        throw new Error('secret provider failure with key AIza123')
      },
    }
    const budget = createBudget({ perIpPerDay: 10, globalPerDay: 100, cooldownMs: 1000 })
    const app = createApp({ llm, content, live: { issuer, budget, maxSessionSeconds: 600, model: 'm' } })
    const res = await request(app).post('/api/live/token').send(valid)
    expect(res.status).toBe(502)
    expect(JSON.stringify(res.body)).not.toContain('AIza123')
  })
})
