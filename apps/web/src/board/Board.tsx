import { useMemo } from 'react'
import { Chessboard } from 'react-chessboard'
import { buildPositions } from './positions'

// Shows `fen` after the first `applied` moves. Display only: pieces cannot be dragged.
// The lesson decides when each move is applied, so the board moves in step with the voice.
export function Board({ fen, moves, applied, width = 'min(100%, 360px)' }: { fen: string; moves: string[]; applied: number; width?: string }) {
  const positions = useMemo(() => buildPositions(fen, moves), [fen, moves])

  return (
    <div data-tour="board" style={{ width }}>
      <Chessboard options={{ position: positions[Math.min(applied, positions.length - 1)], allowDragging: false, id: 'lesson-board' }} />
    </div>
  )
}
