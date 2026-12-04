import { describe, expect, it } from 'vitest'
import { buildPositions } from './positions'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('buildPositions', () => {
  it('returns the start FEN plus one FEN per move', () => {
    const fens = buildPositions(START, ['e4', 'e5'])
    expect(fens).toHaveLength(3)
    expect(fens[0]).toBe(START)
    expect(fens[1]).toContain('4P3')
  })

  it('returns only the start position when there are no moves', () => {
    expect(buildPositions(START, [])).toEqual([START])
  })

  it('throws on an illegal move', () => {
    expect(() => buildPositions(START, ['e5'])).toThrow()
  })
})
