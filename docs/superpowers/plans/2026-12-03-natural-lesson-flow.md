# Lección más natural Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Demos del tablero jugada a jugada al ritmo de la voz, respuestas más rápidas y variadas ("otras palabras" explica distinto), y voz elegible.

**Architecture:** El contenido `.md` lleva el texto de cada jugada; el servidor emite el `board` después del texto del segmento; el cliente trata `board` como barrera y reproduce jugada → voz → siguiente. Un clasificador local resuelve respuestas obvias antes del LLM. `VoiceOutput` expone voces y `Progress` guarda la elegida.

**Tech Stack:** TypeScript, Express, LangGraph, vitest (api y web), React, chess.js, react-chessboard.

**Spec:** `docs/superpowers/specs/2026-12-03-natural-lesson-flow-design.md`

## Global Constraints

- Formato de jugada en `.md`: `- san | frase`; `moves: e4 e5` (una línea) sigue válido sin frase; `moves:` vacío = sin jugadas.
- es y en deben tener la misma forma (mismos módulos, segmentos y demos); los tests de contenido ya lo exigen (100–170 palabras por módulo contando solo `text`, 3–5 segmentos).
- `Progress.voiceName` es opcional; datos antiguos siguen válidos.
- Micrófono tras pregunta: `timeoutMs: 4000`.
- `previous` (request): opcional, máx. 1500 caracteres.
- Las jugadas de las demos deben ser legales (test existente).

## Review Focus

- Demo sin jugadas (`moves:` vacío) no debe bloquear ni romper el flujo.
- Usuario interrumpe a mitad de la demo: la demo se cancela y no habla más.
- "no entendí" nunca se clasifica localmente como `yes`; "no" a la pregunta de cierre = sin preguntas.
- Voz guardada que ya no existe → automática, sin error.
- Cambiar de idioma limpia la voz elegida.

---

### Task 1: Contenido con texto por jugada

**Files:**
- Modify: `apps/api/src/content/types.ts`, `apps/api/src/content/loader.ts`
- Modify: `content/es/modules/*.md`, `content/en/modules/*.md` (las 7 demos)
- Test: `apps/api/test/loader.test.ts`, `apps/api/test/content.test.ts`

**Interfaces:**
- Produces: `interface BoardStep { san: string; say?: string }`; `Segment.board?: { fen: string; moves: BoardStep[] }`.

- [ ] **Step 1:** En `loader.test.ts` añadir tests: (a) `moves:` + líneas `- e4 | Texto` → `[{san:'e4',say:'Texto'}]`; (b) `moves: e4 e5` → `[{san:'e4'},{san:'e5'}]`; (c) `moves:` vacío → `[]`. En `content.test.ts` cambiar el test de legalidad a iterar `s.board.moves.map(m => m.san)` y añadir un test: toda jugada de toda demo real tiene `say` no vacío.
- [ ] **Step 2:** Ejecutar `npm test -w apps/api` → fallan.
- [ ] **Step 3:** Implementar `BoardStep` en `types.ts` y en `loader.ts` `parseSegment` debe leer el bloque `board`: `fen:` y una lista `moves` en cualquiera de las dos formas (línea con jugadas separadas por espacio, o líneas `- san | frase` siguientes).
- [ ] **Step 4:** Reescribir las 7 demos de `content/es` y `content/en` al formato nuevo con una frase corta por jugada (qué hace y por qué), y quitar de `text` frases tipo "mira cómo…" que la demo ya cubre, manteniendo 100–170 palabras por módulo y es/en paralelos. Actualizar los fixtures `apps/api/test/fixtures/content/es/modules/01-sample.md` solo si el test falla.
- [ ] **Step 5:** `npm test -w apps/api` → PASS. Commit `feat(content): per-move text for board demos`.

### Task 2: Clasificador local + intención `rephrase`

**Files:**
- Create: `apps/api/src/lesson/quick-intent.ts`
- Modify: `apps/api/src/llm.ts`
- Test: `apps/api/test/quick-intent.test.ts`, `apps/api/test/llm.test.ts`

**Interfaces:**
- Produces: `Intent = 'yes'|'no'|'repeat'|'rephrase'|'question'` (en `llm.ts`); `quickIntent(text: string, lang: Lang, context: 'clear'|'close'): Intent | null`.

- [ ] **Step 1:** Tests de `quickIntent` (tabla es/en): "sí","claro","vale","ok","yes" → `yes`; "no","no entendí","no gracias" → `no`; "repite","otra vez","say it again" → `repeat`; "explícamelo con otras palabras","de otra forma","más simple","explain it differently" → `rephrase`; "me gustó","¿por qué el alfil va en diagonal?", "" → `null` (cae al LLM). Verificar que "no entendí" no devuelve `yes` y que con `context='close'`, "no" → `no`.
- [ ] **Step 2:** Ejecutar → falla.
- [ ] **Step 3:** Implementar `quickIntent`: normaliza (minúsculas, sin tildes, sin puntuación); `rephrase` y `repeat` por patrones (rephrase primero); `yes`/`no` solo si la frase completa (≤4 palabras) coincide con la lista; todo lo demás `null`.
- [ ] **Step 4:** En `llm.ts` añadir `rephrase` al tipo y al `IntentSchema`, y reescribir `CLASSIFY_PROMPT`: el tutor comprobó cómo va el alumno (no una pregunta fija); comentario positivo/opinión = `yes`; `rephrase` = pide otras palabras/más simple; `repeat` = oír exactamente lo mismo. Mantener las definiciones de `close`.
- [ ] **Step 5:** `npm test -w apps/api` → PASS. Commit `feat(api): local intent classifier and rephrase intent`.

### Task 3: Grafo — orden de eventos, variedad, rephrase, previous

**Files:**
- Modify: `apps/api/src/lesson/copy.ts`, `apps/api/src/lesson/graph.ts`, `apps/api/src/lesson/prompts.ts`, `apps/api/src/routes/lesson.ts`
- Test: `apps/api/test/lesson-graph.test.ts`, `apps/api/test/lesson-route.test.ts`, nuevo `apps/api/test/copy.test.ts`

**Interfaces:**
- Consumes: `quickIntent`, `BoardStep`.
- Produces: `copy(lang).checkQuestion(): string` y `copy(lang).closeQuestion(): string` (funciones; eligen al azar sin repetir la anterior inmediata, estado por idioma en el módulo); `LessonRequest.previous?: string`; evento `{ type: 'board'; fen: string; moves: BoardStep[] }`; `clarifyUser(segment, previous?: string): string`.

- [ ] **Step 1:** Tests: `copy.test.ts` — 20 llamadas seguidas a `checkQuestion()` nunca devuelven la misma frase dos veces seguidas y hay ≥3 frases distintas (es y en). Grafo: (a) `narrate` emite texto del segmento, luego `board` (con `moves` como `BoardStep[]`), luego la pregunta de cierre — el índice del evento `board` es mayor que el del primer `text` y menor que el del último; (b) `await_clear` + `userText:'explícamelo con otras palabras'` con LLM falso que falla si se llama `classify` → llama `stream` (aclarar), fase `await_clear`; (c) `previous:'texto viejo'` aparece en el `user` enviado al LLM; (d) "sí" no llama a `classify`. Ruta: body con `previous` válido pasa, >1500 caracteres → 400.
- [ ] **Step 2:** Ejecutar → falla.
- [ ] **Step 3:** Implementar: listas de frases en `copy.ts` ("¿Alguna duda?", "¿Qué te pareció?", "¿Vas bien hasta aquí?"…; cierre: "¿Tienes alguna pregunta antes de terminar?"…, y sus equivalentes en inglés); en `graph.ts` `narrar` emite el `board` tras `speak`; `interpretar*` usan `quickIntent(...) ?? await llm.classify(...)`; `rephrase` → `aclarar` desde `await_clear` y `responder` desde `await_close`; `aclarar` usa `clarifyUser(segment, s.req.previous)`; `clarifySystem` pide no repetir las palabras de la explicación anterior. `previous` se añade a `Body` (`z.string().max(1500).optional()`), a `LessonRequest` y a la interrupción (se ignora).
- [ ] **Step 4:** `npm test -w apps/api` → PASS. Commit `feat(api): varied check questions, rephrase and ordered board event`.

### Task 4: Cliente — tablero controlado y demo por barrera

**Files:**
- Modify: `apps/web/src/api/types.ts`, `apps/web/src/board/Board.tsx`, `apps/web/src/lesson/Lesson.tsx`, `apps/web/src/lesson/session.ts`
- Test: `apps/web/src/lesson/Lesson.test.tsx`, `apps/web/src/lesson/session.test.ts`, test nuevo de `Board` si no existe

**Interfaces:**
- Consumes: evento `board` con `moves: {san:string; say?:string}[]`, `LessonRequest.previous?`.
- Produces: `Board({ fen, moves, applied }: { fen: string; moves: string[]; applied: number })` (sin timers: muestra `buildPositions(fen, moves)[applied]`).

- [ ] **Step 1:** Tests: `Board` muestra la posición `applied` (con react-chessboard mockeado como en los tests existentes, o comprobando `buildPositions`). `Lesson`: con un `step` falso que emite `text`, `board` con 2 jugadas con `say`, `text` de pregunta, `done`: la voz recibe en este orden texto del segmento → frase jugada 1 → frase jugada 2 → pregunta, y el tablero avanza una jugada por frase (voz falsa que resuelve `onIdle` manualmente). Interrumpir (`talk`) durante la demo detiene las frases restantes. Demo con `moves: []` continúa sin bloquear. `buildRequest(state, ctx, userText?, previous?)` incluye `previous` solo en `await_clear` cuando `state.lastNarration` no está vacío.
- [ ] **Step 2:** Ejecutar `npm test -w apps/web` → falla.
- [ ] **Step 3:** Cambiar el tipo `board` en `types.ts` y añadir `previous?: string` a `LessonRequest`. `Board.tsx`: quitar `setInterval`, mostrar la posición `applied`. `Lesson.tsx`: estado `applied`; en el bucle del stream, al llegar `board`: vaciar el buffer pendiente, `await waitIdle()`, `setBoard`, `setApplied(0)`, y por cada jugada `setApplied(i+1)`, `speak(say)`, `await waitIdle()` y pausa de 500 ms (cancelable); abortar si `myGen !== gen.current`. En `session.ts` `applyEvent` guarda `board.moves` como `string[]` (las `san`). Mic: `timeoutMs: 4000` en `afterStep`. `answer()` envía `previous: stateRef.current.lastNarration` en `await_clear`.
- [ ] **Step 4:** `npm test -w apps/web` y `npm run lint -w apps/web` → PASS. Commit `feat(web): step-by-step board demos paced by voice`.

### Task 5: Selector de voz

**Files:**
- Modify: `apps/web/src/voice/output.ts`, `apps/web/src/store/progress.ts`, `apps/web/src/components/Header.tsx`, `apps/web/src/App.tsx`, `apps/web/src/i18n/strings.ts`
- Test: `apps/web/src/voice/output.test.ts`, `apps/web/src/store/progress.test.ts`, `apps/web/src/screens/screens.test.tsx` (o test de Header), `apps/web/src/i18n/i18n.test.ts`

**Interfaces:**
- Produces: `VoiceOutput.voices(lang: Lang): string[]` (nombres), `VoiceOutput.setVoice(name?: string): void`, `VoiceOutput.onVoicesChanged(cb: () => void): void`; `Progress.voiceName?: string`; `Header` props nuevas `voices: string[]`, `voiceName?: string`, `onVoice: (name?: string) => void`, `onTestVoice: () => void`; strings `voice`, `voiceAuto`, `voiceTest` (es/en).

- [ ] **Step 1:** Tests: `voices('es')` filtra por idioma con `speechSynthesis.getVoices` falso; `setVoice('X')` hace que `speak` use esa voz y un nombre inexistente cae a la automática; `isProgress` acepta datos sin `voiceName`; Header muestra "Automática" + voces y llama `onVoice`/`onTestVoice`; claves es/en iguales.
- [ ] **Step 2:** Ejecutar → falla.
- [ ] **Step 3:** Implementar en `output.ts` (`pickVoice` usa el nombre elegido si existe; `voiceschanged` dispara los callbacks); `Progress.voiceName?`; Header con `<select aria-label={t(lang,'voice')}>` y botón de prueba; `App.tsx`: estado de voces, `voice.setVoice(progress.voiceName)` al cargar/cambiar, `changeLang` limpia `voiceName`, "Probar" dice una frase corta con `voice.speak`.
- [ ] **Step 4:** `npm test` (raíz) y `npm run lint -w apps/web` → PASS. Commit `feat(web): voice selector`.

### Task 6: Verificación

- [ ] `npm test` en la raíz y `npm run build` pasan. Actualizar la sección de verificación manual del README (demo paso a paso, "otras palabras" dos veces, cambio de voz). Commit `docs: update manual checks`.
