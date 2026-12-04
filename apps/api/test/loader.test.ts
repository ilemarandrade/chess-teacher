import fs from 'node:fs'
import os from 'node:os'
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
    expect(seg.board?.moves).toEqual([{ san: 'e4' }, { san: 'e5' }])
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

describe('board steps', () => {
  const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const fence = '`'.repeat(3)
  const load = (board: string) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-'))
    fs.mkdirSync(path.join(root, 'es/modules'), { recursive: true })
    const md = ['---', 'id: x', 'title: X', '---', '', '## a', 'Texto.', '', `${fence}board`, `fen: ${FEN}`, board, fence, '']
    fs.writeFileSync(path.join(root, 'es/modules/01-x.md'), md.join('\n'))
    return createContentLoader(root).loadModules('es')[0].segments[0].board
  }

  it('reads one line per move with its text', () => {
    expect(load('moves:\n- e4 | El peón avanza.\n- e5 | Las negras responden.')?.moves).toEqual([
      { san: 'e4', say: 'El peón avanza.' },
      { san: 'e5', say: 'Las negras responden.' },
    ])
  })
  it('an empty moves list means no steps', () => {
    expect(load('moves:')?.moves).toEqual([])
  })
})
