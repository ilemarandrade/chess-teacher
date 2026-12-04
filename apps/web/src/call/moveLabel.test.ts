import { describe, expect, it } from 'vitest'
import { moveLabel } from './moveLabel'

describe('moveLabel', () => {
  it('is the start label when no move has been applied', () => {
    expect(moveLabel({ fen: 'x', moves: ['e4', 'e5', 'Nf3'], applied: 0 })).toEqual({ kind: 'start', total: 3 })
  })
  it('names the last applied move', () => {
    expect(moveLabel({ fen: 'x', moves: ['e4', 'e5', 'Nf3'], applied: 2 })).toEqual({ kind: 'move', n: 2, total: 3, san: 'e5' })
  })
})
