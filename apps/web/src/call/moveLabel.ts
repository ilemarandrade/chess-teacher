import type { BoardState } from '../live/types'

export type MoveLabel = { kind: 'start'; total: number } | { kind: 'move'; n: number; total: number; san: string }

/** The caption under the board, derived from the controller's validated state (never from model text). */
export function moveLabel(b: BoardState): MoveLabel {
  const total = b.moves.length
  if (b.applied === 0) return { kind: 'start', total }
  return { kind: 'move', n: b.applied, total, san: b.moves[b.applied - 1] }
}
