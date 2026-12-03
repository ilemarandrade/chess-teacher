---
id: movement
title: How the pieces move
objectives:
  - Move pawn, knight and bishop
  - Know rook, queen and king
---

## pawn
A pawn moves one square forward, or two on its first move. It never moves backward, and it cannot advance if a piece stands right in front of it. It is the humblest piece, but the most numerous.

```board
fen: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1
moves:
- e4 | The king's pawn advances two squares, as its first move allows, and takes the center.
```

## knight
The knight moves in an L shape: two squares straight and one to the side. It is the only piece that can jump over others.

```board
fen: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1
moves:
- Nf3 | The knight leaves g1, jumps over the pawns and lands on f3.
```

## bishop
The bishop moves diagonally as many squares as it likes, always staying on the same color. Each player has two bishops, one for each color of square.

## strong
The rook moves in straight lines. The queen combines rook and bishop. The king moves just one square in any direction.
