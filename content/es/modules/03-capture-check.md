---
id: capture-check
title: Captura y jaque
objectives:
  - Capturar piezas
  - Entender el jaque
---

## captura
Para capturar, una pieza se mueve a la casilla de una pieza rival y la retira del tablero. Casi todas capturan como se mueven. Capturar es la forma principal de ganar material, pero conviene mirar antes si la pieza está protegida. El peón es distinto: captura en diagonal, un paso hacia delante.

```board
fen: rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2
moves:
- exd5 | El peón de e4 captura en diagonal el peón de d5 y lo retira del tablero.
```

## jaque
Cuando una pieza amenaza al rey rival, se dice jaque. El rey no se captura: el jugador debe salir del jaque en su turno.

```board
fen: rnbqkbnr/ppppp1pp/5p2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2
moves:
- Qh5+ | La dama blanca va a h5 y da jaque: amenaza directamente al rey negro.
```

## salidas
Un movimiento que deje a tu propio rey en jaque nunca es legal. Hay tres formas de salir de un jaque: mover el rey, bloquear el ataque con otra pieza o capturar la pieza que da jaque.
