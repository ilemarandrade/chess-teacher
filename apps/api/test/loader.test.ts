import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createContentLoader } from '../src/content/loader'

const loader = createContentLoader(path.join(__dirname, 'fixtures/content'))

describe('content loader', () => {
  it('loads modules with segments in order', () => {
    const modules = loader.loadModules('es')
    expect(modules).toHaveLength(1)
    expect(modules[0].id).toBe('sample')
    expect(modules[0].title).toBe('Módulo de ejemplo')
    expect(modules[0].segments).toHaveLength(2)
    expect(modules[0].segments[0].text).toBe('Este es el primer segmento.')
    expect(modules[0].segments[0].board).toBeUndefined()
  })

  it('parses the board block of a segment', () => {
    const seg = loader.loadModules('es')[0].segments[1]
    expect(seg.text).toBe('Este es el segundo segmento con tablero.')
    expect(seg.board?.moves).toEqual(['e4', 'e5'])
    expect(seg.board?.fen.startsWith('rnbqkbnr')).toBe(true)
  })

  it('returns undefined for an unknown module', () => {
    expect(loader.loadModule('es', 'nope')).toBeUndefined()
    expect(loader.loadModule('es', 'sample')?.id).toBe('sample')
  })

  it('loads the exam', () => {
    expect(loader.loadExam('es')).toEqual([
      { id: 'q1', moduleId: 'sample', prompt: '¿Pregunta?', options: ['a', 'b', 'c'], answer: 1 },
    ])
  })
})
