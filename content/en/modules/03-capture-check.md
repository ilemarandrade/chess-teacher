---
id: capture-check
title: Capture and check
objectives:
  - Capture pieces
  - Understand check
---

## capture
To capture, a piece moves onto an enemy piece's square and removes it from the board. Most pieces capture the way they move. Capturing is the main way to win material, but first check whether the piece is protected. The pawn is different: it captures diagonally, one step forward.

```board
fen: rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2
moves: exd5
```

## check
When a piece attacks the enemy king, it is called check. The king is never captured: the player must get out of check on their turn.

```board
fen: rnbqkbnr/ppppp1pp/5p2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2
moves: Qh5+
```

## escapes
A move that leaves your own king in check is never legal. There are three ways out of check: move the king, block the attack with another piece, or capture the piece giving check.
