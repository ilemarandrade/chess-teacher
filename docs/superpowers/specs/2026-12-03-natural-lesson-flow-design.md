# Lección más natural: ritmo, tono, tablero paso a paso y voz elegible

Fecha: 2026-12-03. Complementa `2026-12-03-chess-teacher-design.md`.

## Intención

Quien prueba la lección dice que (1) tarda mucho entre lo que dice y la respuesta, (2) "explícamelo con otras palabras" devuelve el mismo texto, (3) el cierre siempre es "¿Quedó claro?", (4) el tablero hace las jugadas muy rápido y para un principiante es confuso, y (5) quiere elegir la voz. El objetivo es que se sienta como un profesor paciente: habla, mueve una pieza, explica por qué, espera, sigue.

## Objetivos

- Las demos del tablero avanzan **una jugada a la vez al ritmo de la voz**: la voz anuncia/explica la jugada y la pieza se mueve; no pasa a la siguiente hasta terminar de hablar.
- El texto de cada jugada está **escrito a mano en los `.md`** (es y en). El LLM nunca explica ni inventa jugadas.
- "Otras palabras / de otra forma / no entendí" produce una explicación **distinta** a la anterior. "Repite" sigue reproduciendo el mismo audio.
- Respuestas obvias (sí, no, repite, otras palabras) se entienden **sin llamar al LLM**.
- Preguntas de cierre variadas y amables; las respuestas abiertas ("me gustó", "bien") cuentan como "adelante".
- El alumno elige la voz entre las que ofrece su navegador para el idioma actual, puede probarla, y la elección se recuerda.

## No objetivos

- Voz neuronal/en la nube, control de velocidad, tono de voz.
- Que el alumno avance jugada a jugada con "siguiente" (se descartó: va automático).
- Explicaciones de jugadas generadas por LLM (descartado: más latencia y riesgo de invención).
- Cambios en la prueba final, en el mapa de módulos o en el tour.

## Anti-objetivos (fallaría aunque "funcione")

- Que el tablero se mueva antes o después de lo que dice la voz.
- Que se hable la pregunta de cierre antes de terminar la demo.
- Que un "sí" claro siga costando una llamada al LLM.
- Que "no entendí" o "explícalo distinto" se interprete mal por una regla local demasiado codiciosa.

## Restricciones

- Hoy el servidor es sin estado: una petición = un paso del grafo, y los eventos (`text`, `board`, `action`, `error`, `done`) llegan por stream. La voz y el tablero viven en el navegador.
- Voces: solo Web Speech (`speechSynthesis.getVoices()`); la lista puede cargarse tarde (evento `voiceschanged`) y depende del equipo.
- Progreso en `localStorage` (`chess-teacher:v1`); datos antiguos sin campos nuevos deben seguir siendo válidos.
- El contenido de demos existente: 7 demos (`moves:` vacío, 1 jugada, y dos de 5–7). Todas deben seguir funcionando y los tests de contenido garantizan que las jugadas son legales.

## Enfoques considerados (jugadas del tablero)

- **A. Texto escrito a mano en el `.md` (elegido).** Instantáneo, gratis, exacto, bilingüe. Costo: hay que redactar el texto de cada jugada de cada demo.
- B. LLM en vivo por jugada. Descartado: una llamada por jugada añade la espera que se quiere quitar y puede inventar.
- C. Frase base generada por código con `chess.js` + comentario opcional. Descartado por el usuario a favor de A.

## Diseño

### 1. Contenido: texto por jugada

En el bloque `board` cada jugada puede llevar su frase:

```board
fen: ...
moves:
- e4 | El peón del rey avanza dos casillas y toma el centro.
- e5 | Las negras responden igual.
```

Compatibilidad: `moves: e4 e5 Nf3` (una línea) sigue siendo válido; esas jugadas no tienen frase (se mueven con una pausa corta, sin voz). `moves:` vacío = demo sin jugadas (solo posición). El loader produce `board: { fen, moves: { san, say? }[] }`. Hay que reescribir el texto de las 7 demos (es y en) para que cada jugada tenga frase y quitar de los segmentos frases como "mira cómo avanza…" que ya cubre la demo.

### 2. API: orden de eventos al narrar

`narrar` emite: texto del segmento → `board` (fen + steps con `san` y `say`) → pregunta de cierre. Antes el `board` iba primero. El tipo `board` del contrato (`LessonEvent`, `apps/web/src/api/types.ts`) cambia de `moves: string[]` a `moves: {san, say?}[]`.

### 3. Cliente: el evento `board` es una barrera

En `Lesson.tsx` el bucle que consume el stream, al recibir `board`: espera a que termine la voz pendiente; muestra la posición inicial; por cada jugada: aplica la jugada al tablero, dice `say` (si hay) y espera a que termine, con una pausa breve; al acabar continúa con el resto del stream (la pregunta de cierre). Si el alumno interrumpe o sale (`gen` cambia), la demo se cancela.

`Board.tsx` pasa a ser controlado: recibe `fen` y el número de jugadas aplicadas y muestra esa posición (se mantiene `buildPositions`). Se elimina el `setInterval` de 1200 ms.

### 4. Preguntas variadas

`lesson/copy.ts` guarda **listas** de frases por idioma (comprobación tras explicar: "¿Alguna duda?", "¿Qué te pareció?", "¿Vas bien hasta aquí?"…; cierre del módulo: "¿Tienes alguna pregunta antes de terminar?"…). Se elige una al azar sin repetir la anterior inmediata. El prompt del clasificador deja de nombrar una pregunta fija: describe "el tutor comprobó cómo va el alumno" y define que un comentario positivo u opinión ("me gustó", "bien") es `yes`.

### 5. Intención nueva y clasificación local

- `Intent` suma `rephrase` (pide explicarlo de otra forma / con otras palabras). Rama `await_clear`: `rephrase` → `aclarar`, igual que `no`. En `await_close`, `rephrase` → `responder`.
- Se redefine `repeat` en el prompt como "pide oír exactamente lo mismo otra vez"; `rephrase` como "otras palabras, más simple, de otra forma".
- Nuevo clasificador local (función pura, junto a `llm.ts`) que normaliza (minúsculas, sin tildes ni puntuación) y reconoce respuestas cortas e inequívocas en es/en para `yes`, `no`, `repeat` y `rephrase`. Si no hay coincidencia clara, cae al LLM. Reglas conservadoras: "no entendí" → `no` en comprobación; un "no" solo vale por sí mismo si la respuesta es muy corta.
- `aclarar` recibe el texto de la explicación anterior (`previous`, campo opcional del request, validado y con tope de longitud) y el prompt pide no repetir esas palabras.

### 6. Esperas

El micrófono espera menos tras la pregunta (de 6 s a 4 s). Con la clasificación local, "sí/no/repite/otras palabras" ahorran un viaje al LLM; la explicación sigue siendo en streaming y la voz empieza con la primera frase completa.

### 7. Selector de voz

- `VoiceOutput` gana `voices(lang)` (voces del navegador cuyo idioma empieza por `lang`), `setVoice(name | undefined)` y notificación cuando la lista cambia (`voiceschanged`). `undefined` = automática (comportamiento actual).
- `Progress` suma `voiceName?: string` (opcional; `isProgress` lo acepta ausente). Si la voz guardada ya no existe se usa la automática.
- UI: junto al selector de idioma del `Header`, un `<select>` "Voz" con "Automática" + las voces del idioma, y un botón "Probar" que dice una frase corta con la voz elegida. Cambiar de idioma reinicia la elección a automática. Cambiar de voz durante una lección aplica desde la siguiente frase.
- Textos nuevos en `i18n/strings.ts` (es/en).

## Pruebas

Se actualizan/añaden: loader (formato nuevo y antiguo de `moves`, demos del contenido legales), `graph` (orden de eventos, `rephrase`, `previous`), clasificador local (tabla de frases es/en, casos ambiguos que caen al LLM), `copy` (no repite la frase anterior), `Lesson` (la voz y el tablero avanzan en orden; interrupción cancela la demo), `Board` controlado, `output` (lista y elección de voz), `progress` (retrocompatibilidad), `Header`. Verificación manual en Chrome: demo del mate del pastor paso a paso con voz, "explícalo con otras palabras" dos veces seguidas, cierre variado, cambio de voz con persistencia al recargar.

## Se deja al implementador

Texto exacto de las frases y pausas entre jugadas, lista concreta de frases de reconocimiento local, y el aspecto del selector.

## Decisiones tomadas por mí (revisar)

- Formato `- san | frase` en el `.md`.
- Que la pregunta de cierre se diga después de la demo (reordenar eventos en servidor).
- Micrófono 4 s; clasificación local antes del LLM con reglas conservadoras.
- Voz guardada en el progreso local, con "Automática" por defecto.
