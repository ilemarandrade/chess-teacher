import { useEffect, useMemo, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import { buildPositions } from './positions'

// Shows `fen` and plays `moves` one by one. Display only: pieces cannot be dragged.
// A new fen/moves pair restarts the playback.
export function Board({ fen, moves, stepMs = 1200 }: { fen: string; moves: string[]; stepMs?: number }) {
  const positions = useMemo(() => buildPositions(fen, moves), [fen, moves])
  const [step, setStep] = useState(0)

  useEffect(() => {
    setStep(0)
    const timer = setInterval(() => setStep((s) => (s < positions.length - 1 ? s + 1 : s)), stepMs)
    return () => clearInterval(timer)
  }, [positions, stepMs])

  return (
    <div data-tour="board" style={{ width: 'min(100%, 360px)' }}>
      <Chessboard options={{ position: positions[step], allowDragging: false, id: 'lesson-board' }} />
    </div>
  )
}
