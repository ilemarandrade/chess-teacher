import { describe, expect, it } from 'vitest'
import type { Module } from '../src/content/types'
import { buildTutorInstructions, offTopicMessage, publicSegments, TOOL_DECLARATIONS } from '../src/live/config'

const module_: Module = {
  id: 'mate-draw',
  title: 'Jaque mate y tablas',
  objectives: [],
  segments: [
    { text: 'Si el rey está en jaque y no tiene salida, es jaque mate.' },
    {
      text: 'Este es el mate del pastor.',
      board: {
        fen: 'startfen',
        moves: [
          { san: 'Bc4', say: 'El alfil sale a c4.' },
          { san: 'Qxf7#', say: 'La dama da mate.' },
        ],
      },
    },
  ],
}

describe('buildTutorInstructions', () => {
  const es = buildTutorInstructions(module_, 'es', 'Ana')

  it('carries the student name and every segment of the module', () => {
    expect(es).toContain('Ana')
    expect(es).toContain('Si el rey está en jaque y no tiene salida, es jaque mate.')
    expect(es).toContain('Este es el mate del pastor.')
  })

  it('lists each demo move with the sentence to say, in order', () => {
    expect(es).toContain('Bc4')
    expect(es).toContain('El alfil sale a c4.')
    expect(es.indexOf('Bc4')).toBeLessThan(es.indexOf('Qxf7#'))
  })

  it('names the four tools and separates chess-outside-module from off-topic', () => {
    for (const tool of ['move', 'next_segment', 'off_topic', 'finish_module']) expect(es).toContain(tool)
    expect(es).toMatch(/not a strike|no cuenta/i)
  })

  it('is written in the language of the lesson', () => {
    expect(es).toMatch(/español|Spanish/i)
    expect(buildTutorInstructions(module_, 'en', 'Ana')).toMatch(/English/)
  })
})

describe('publicSegments', () => {
  it('exposes fen and SAN moves only (never the spoken sentences)', () => {
    const segments = publicSegments(module_)
    expect(segments).toEqual([
      { index: 0 },
      { index: 1, board: { fen: 'startfen', moves: ['Bc4', 'Qxf7#'] } },
    ])
    expect(JSON.stringify(segments)).not.toContain('El alfil sale')
  })
})

describe('TOOL_DECLARATIONS', () => {
  it('declares exactly the four tools; only move takes a parameter', () => {
    expect(TOOL_DECLARATIONS.map((t) => t.name)).toEqual(['move', 'next_segment', 'off_topic', 'finish_module'])
    expect(TOOL_DECLARATIONS[0].parameters?.required).toEqual(['san'])
    for (const t of TOOL_DECLARATIONS.slice(1)) expect(t.parameters).toBeUndefined()
  })
})

describe('offTopicMessage', () => {
  it('warns with the remaining count on strikes 1 and 2, and says goodbye on 3', () => {
    expect(offTopicMessage(1, 'es')).toMatch(/2/)
    expect(offTopicMessage(2, 'es')).toMatch(/1/)
    expect(offTopicMessage(3, 'es')).toMatch(/desp[ií]dete|adiós/i)
    expect(offTopicMessage(1, 'en')).toMatch(/2/)
    expect(offTopicMessage(3, 'en')).toMatch(/goodbye/i)
    expect(offTopicMessage(3, 'en')).not.toMatch(/left/i)
  })
})
