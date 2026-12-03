---
id: movement
title: Cómo se mueven las piezas
objectives:
  - Mover peón, caballo y alfil
  - Conocer torre, dama y rey
---

## peon
El peón avanza una casilla hacia delante, o dos en su primera jugada. Nunca retrocede, y tampoco puede avanzar si hay una pieza justo delante. Es la pieza más humilde, pero la más numerosa.

```board
fen: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1
moves:
- e4 | El peón del rey avanza dos casillas, como permite su primera jugada, y ocupa el centro.
```

## caballo
El caballo se mueve en forma de L: dos casillas en línea recta y una al lado. Es la única pieza que puede saltar sobre las demás.

```board
fen: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1
moves:
- Nf3 | El caballo sale de g1, salta sobre los peones y aterriza en f3.
```

## alfil
El alfil se mueve en diagonal todas las casillas que quiera, siempre sobre el mismo color. Cada jugador tiene dos alfiles, uno por cada color de casilla.

## fuertes
La torre va en línea recta. La dama combina torre y alfil. El rey se mueve una sola casilla en cualquier dirección.
