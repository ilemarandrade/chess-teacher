import path from 'node:path'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { createContentLoader } from '../src/content/loader'
import type { Lang } from '../src/content/types'

const loader = createContentLoader(path.join(__dirname, '../../../content'))
const IDS = ['board', 'movement', 'capture-check', 'mate-draw', 'opening']
const words = (s: string) => s.split(/\s+/).filter(Boolean).length

describe.each(['es', 'en'] as Lang[])('real course content (%s)', (lang) => {
  const modules = loader.loadModules(lang)

  it('has the five modules in order', () => {
    expect(modules.map((m) => m.id)).toEqual(IDS)
  })

  it('keeps each module spoken length near one minute (100-170 words, 3-5 segments)', () => {
    for (const m of modules) {
      const total = m.segments.reduce((n, s) => n + words(s.text), 0)
      expect(m.segments.length, m.id).toBeGreaterThanOrEqual(3)
      expect(m.segments.length, m.id).toBeLessThanOrEqual(5)
      expect(total, m.id).toBeGreaterThanOrEqual(100)
      expect(total, m.id).toBeLessThanOrEqual(170)
    }
  })

  it('has only legal board demos (FEN valid, every SAN playable)', () => {
    for (const m of modules)
      for (const s of m.segments) {
        if (!s.board) continue
        const chess = new Chess(s.board.fen)
        for (const { san } of s.board.moves) expect(() => chess.move(san), `${m.id}: ${san}`).not.toThrow()
      }
  })

  it('every board move has text to say', () => {
    for (const m of modules)
      for (const s of m.segments)
        for (const mv of s.board?.moves ?? []) expect(mv.say?.trim(), `${m.id}: ${mv.san}`).toBeTruthy()
  })

  it('has a 10-question exam, 2 per module, well formed', () => {
    const exam = loader.loadExam(lang)
    expect(exam).toHaveLength(10)
    expect(new Set(exam.map((q) => q.id)).size).toBe(10)
    for (const id of IDS) expect(exam.filter((q) => q.moduleId === id)).toHaveLength(2)
    for (const q of exam) {
      expect(q.options.length).toBeGreaterThanOrEqual(3)
      expect(q.options.length).toBeLessThanOrEqual(4)
      expect(q.answer).toBeGreaterThanOrEqual(0)
      expect(q.answer).toBeLessThan(q.options.length)
    }
  })
})

describe('es and en are parallel', () => {
  it('same module ids, segment counts and board counts', () => {
    const shape = (l: Lang) =>
      loader.loadModules(l).map((m) => [m.id, m.segments.length, m.segments.filter((s) => s.board).length])
    expect(shape('en')).toEqual(shape('es'))
  })
})
