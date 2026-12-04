---
id: mate-draw
title: Jaque mate y tablas
objectives:
  - Reconocer el jaque mate
  - Saber cuándo hay tablas
---

## mate
Si el rey está en jaque y no tiene ninguna salida, es jaque mate y la partida termina. Gana quien da el mate. Por eso proteger al rey es lo más importante de toda la partida.

## pastor
Este es el mate del pastor, un truco de principiantes que se juega en solo cuatro jugadas. Con una defensa sencilla se evita. La dama y el alfil atacan juntos el peón de f7 y el rey no puede escapar.

```board
fen: rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2
moves:
- Bc4 | El alfil sale a c4 y apunta al peón de f7.
- Nc6 | Las negras sacan un caballo, sin ver el peligro.
- Qh5 | La dama sube a h5 y también ataca f7.
- Nf6 | Las negras atacan la dama, pero no defienden f7.
- Qxf7# | La dama captura en f7: es jaque mate, el rey no tiene salida.
```

## tablas
Una partida también puede acabar en tablas, es decir, empate. Ocurre por ahogado, cuando un jugador no está en jaque pero no tiene ninguna jugada legal, o si ambos jugadores lo acuerdan.
