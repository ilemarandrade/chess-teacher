import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'

describe('createApp', () => {
  it('GET /health returns ok', async () => {
    const res = await request(createApp()).get('/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
  })

  it('allows any origin (CORS open in v1)', async () => {
    const res = await request(createApp()).get('/health')
    expect(res.headers['access-control-allow-origin']).toBe('*')
  })

  it('rate limits to 60 requests per minute per IP', async () => {
    const app = createApp()
    let last = 200
    for (let i = 0; i < 61; i++) last = (await request(app).get('/health')).status
    expect(last).toBe(429)
  })
})

describe('behind a proxy (Railway)', () => {
  it('rate limits each client IP separately using X-Forwarded-For', async () => {
    const app = createApp()
    for (let i = 0; i < 60; i++) await request(app).get('/health').set('X-Forwarded-For', '1.1.1.1')
    expect((await request(app).get('/health').set('X-Forwarded-For', '1.1.1.1')).status).toBe(429)
    expect((await request(app).get('/health').set('X-Forwarded-For', '2.2.2.2')).status).toBe(200)
  })
})
