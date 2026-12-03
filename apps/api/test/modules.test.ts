import path from 'node:path'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { createContentLoader } from '../src/content/loader'
import type { LessonLlm } from '../src/llm'

const app = createApp({
  llm: {} as LessonLlm,
  content: createContentLoader(path.join(__dirname, '../../../content')),
})

describe('GET /api/modules', () => {
  it('lists the 5 modules with id, title and segment count, without segment text', async () => {
    const res = await request(app).get('/api/modules?lang=es')
    expect(res.status).toBe(200)
    expect(res.body.modules.map((m: { id: string }) => m.id)).toEqual([
      'board', 'movement', 'capture-check', 'mate-draw', 'opening',
    ])
    expect(res.body.modules[0]).toEqual({ id: 'board', title: 'El tablero y las piezas', segments: 3 })
  })

  it('400 for an invalid lang', async () => {
    expect((await request(app).get('/api/modules?lang=xx')).status).toBe(400)
  })
})
