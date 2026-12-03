import { Chess } from 'chess.js'

/**
 * Turns a start FEN and a list of SAN moves into the sequence of positions to show.
 * Position 0 is the start; position i is the board after move i.
 * Throws if a move is illegal (the content tests also guarantee this for the .md files).
 */
export function buildPositions(fen: string, moves: string[]): string[] {
  const chess = new Chess(fen)
  const fens = [fen]
  for (const san of moves) {
    chess.move(san) // throws on illegal moves
    fens.push(chess.fen())
  }
  return fens
}
