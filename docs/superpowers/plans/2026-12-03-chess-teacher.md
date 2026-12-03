# Chess Teacher Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prototipo de tutor de ajedrez con IA que habla y escucha: curso en 5 módulos cortos, tablero 2D, prueba de opción múltiple con nota, en español e inglés.

**Architecture:** Monorepo npm workspaces. `apps/api` (Express + LangGraph + OpenAI vía LangChain) es **sin estado**: cada petición ejecuta un paso del grafo de la clase y responde por SSE. `apps/web` (React + Vite) guarda el progreso en `localStorage`, usa Web Speech para hablar/escuchar y `chess.js` + `react-chessboard` para el tablero. El contenido vive en `content/{es,en}`.

**Tech Stack:** Node 20+, TypeScript, Express, `@langchain/langgraph`, `@langchain/openai`, `zod`, `gray-matter`, `chess.js`, `express-rate-limit`, `cors`, Vitest, supertest, React 18, Vite, `react-chessboard`, `@testing-library/react`, `driver.js`.

**Spec:** `docs/superpowers/specs/2026-12-03-chess-teacher-design.md`

## Global Constraints

- Idiomas soportados: `es` y `en`. `navigator.language` que empieza por `es` → `es`; cualquier otro → `en`; cambio manual en la cabecera.
- Cada módulo: ~4 segmentos, ~130–150 palabras habladas en total (≈1 minuto). Cinco módulos con ids `board`, `movement`, `capture-check`, `mate-draw`, `opening`.
- Prueba: 10 preguntas (2 por módulo), opción múltiple, calificación en la API; aprueba con ≥ 70 %. Las respuestas correctas nunca viajan al navegador.
- El LLM nunca genera posiciones ni jugadas: el tablero sale solo del bloque `board` del `.md` (FEN + SAN validados con `chess.js`).
- Progreso y nota no dependen de la opinión del LLM; la clave de API solo existe en `.env` de la API (`.env` fuera de git, `.env.example` versionado).
- CORS abierto en v1; límite simple de peticiones por IP (60/min).
- Proveedor LLM inicial OpenAI (`OPENAI_MODEL`, por defecto `gpt-4o-mini`); trazas con `LANGSMITH_TRACING=true`, `LANGSMITH_API_KEY`, `LANGSMITH_PROJECT`.
- Voz: Web Speech API; interfaz `VoiceOutput` con un solo adaptador.
- Sin login, sin base de datos, sin ejercicios jugados, sin otros TTS.

## Review Focus

1. Navegador sin `SpeechRecognition` (Firefox): la clase sigue usable con botones Sí / Repite / Duda y entrada de texto. (Task 8, Task 11)
2. Silencio o transcripción vacía tras "¿quedó claro?": no se avanza ni se cuelga; se re-pregunta y se muestran los botones. (Task 11)
3. `localStorage` vacío, corrupto o nombre de solo espacios: se vuelve a la bienvenida sin romper. (Task 7, Task 10)
4. Error o timeout del LLM, o cuerpo malformado / `moduleId` inexistente: la API responde 400 o un evento `error`; la UI ofrece reintentar sin perder el progreso. (Task 5, Task 11)
5. Pregunta fuera de tema o con intento de inyección ("ignora tus instrucciones"): `responder` declina y vuelve al flujo del módulo. (Task 5)

---

### Task 1: Monorepo, API mínima y límites

**Files:**
- Create: `package.json` (workspaces `apps/*`, scripts `dev`, `test`), `.gitignore` (`node_modules`, `.env`, `dist`, `.superpowers/`), `.env.example`, `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/test/app.test.ts`
- Scaffold: `apps/web` con `npm create vite@latest` (react-ts); añadir Vitest + Testing Library + jsdom

**Interfaces:**
- Produces: `createApp(): express.Express` (en `apps/api/src/app.ts`) con `cors()`, `express.json()`, `rateLimit({windowMs:60_000, limit:60})` y `GET /health → {ok:true}`. `server.ts` carga `dotenv`, escucha `PORT` (3001). Script raíz `npm run dev` levanta API y web a la vez (`concurrently`). Vite proxy `/api → http://localhost:3001`.

- [ ] **Step 1: `git init`, crear workspaces, instalar dependencias (api: express cors express-rate-limit zod dotenv tsx vitest supertest + tipos; web: lo del scaffold).**
- [ ] **Step 2: Test en `apps/api/test/app.test.ts`:** `GET /health` → 200 `{ok:true}`; 61 peticiones seguidas a `/health` → la última devuelve 429; encabezado `access-control-allow-origin: *` presente.
- [ ] **Step 3: Run** `npm test -w apps/api` → FAIL (no existe `createApp`).
- [ ] **Step 4: Implementar `createApp` en `apps/api/src/app.ts` y `server.ts`.**
- [ ] **Step 5: Run** `npm test -w apps/api` → PASS; `npm run dev` arranca web y API (verificar `curl localhost:3001/health`).
- [ ] **Step 6: Commit** `chore: scaffold monorepo with api health, cors and rate limit`

### Task 2: Formato de contenido y cargador

**Files:**
- Create: `apps/api/src/content/types.ts`, `apps/api/src/content/loader.ts`, `apps/api/test/loader.test.ts`, `apps/api/test/fixtures/content/es/modules/01-sample.md`, `apps/api/test/fixtures/content/es/exam.json`

**Interfaces:**
- Produces (`types.ts`): `type Lang = 'es'|'en'`; `interface Segment {text:string; board?:{fen:string; moves:string[]}}`; `interface Module {id:string; title:string; objectives:string[]; segments:Segment[]}`; `interface ExamQuestion {id:string; moduleId:string; prompt:string; options:string[]; answer:number}`.
- Produces (`loader.ts`): `createContentLoader(rootDir: string): { loadModules(lang: Lang): Module[]; loadModule(lang: Lang, id: string): Module | undefined; loadExam(lang: Lang): ExamQuestion[] }`. Módulos ordenados por nombre de archivo (`NN-*.md`).
- Formato `.md`: front-matter YAML (`id`, `title`, `objectives: []`); cada segmento empieza con una línea `## <nombre interno>` (no se habla); el texto sigue; un bloque opcional ` ```board ` con líneas `fen: <FEN>` y `moves: e4 e5 Nf3`. `exam.json`: arreglo de `ExamQuestion`.

- [ ] **Step 1: Test `loader.test.ts`** con el fixture: `loadModules('es')` devuelve 1 módulo con `id:'sample'`, 2 segmentos; el segundo con `board.moves` `['e4','e5']`; `loadModule('es','nope')` → `undefined`; `loadExam('es')` devuelve las preguntas del fixture.
- [ ] **Step 2: Run** `npm test -w apps/api -- loader` → FAIL.
- [ ] **Step 3: Implementar `createContentLoader`** con `gray-matter` y un parser de segmentos por `## `; el bloque `board` se parsea línea a línea.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(api): content loader for markdown modules and exam`

### Task 3: Contenido real (ES + EN) y validación

**Files:**
- Create: `content/es/modules/01-board.md`, `02-movement.md`, `03-capture-check.md`, `04-mate-draw.md`, `05-opening.md`, `content/es/exam.json`, lo mismo en `content/en/`, `apps/api/test/content.test.ts`

**Interfaces:**
- Consumes: `createContentLoader` (Task 2).

- [ ] **Step 1: Test `content.test.ts`** sobre `content/` real, para cada idioma: hay exactamente los 5 ids (`board, movement, capture-check, mate-draw, opening`) en ese orden; cada módulo tiene 3–5 segmentos y entre 100 y 170 palabras en total; todo bloque `board` es válido (`new Chess(fen)` y cada SAN se juega sin error); `es` y `en` tienen los mismos ids y el mismo número de segmentos y de bloques `board`; el examen tiene 10 preguntas, 2 por `moduleId`, 3–4 opciones, `answer` dentro de rango, ids únicos.
- [ ] **Step 2: Run** → FAIL (no hay contenido).
- [ ] **Step 3: Redactar el contenido** (tono claro y hablado, frases cortas, un concepto por segmento; ejemplos de tablero reales: movimiento de peón/caballo/alfil, un jaque, un mate del pastor) en ES y EN. Redacción asistida por el LLM; el autor la revisa antes de dar el hito por cerrado.
- [ ] **Step 4: Run** `npm test -w apps/api -- content` → PASS.
- [ ] **Step 5: Commit** `feat(content): five beginner modules and exam in es/en`

### Task 4: Fábrica del LLM

**Files:**
- Create: `apps/api/src/llm.ts`, `apps/api/test/llm.test.ts`

**Interfaces:**
- Produces: `type Intent = 'yes'|'no'|'repeat'|'question'`; `interface LessonLlm { stream(system: string, user: string): AsyncIterable<string>; classify(userText: string, context: 'clear'|'close', lang: Lang): Promise<Intent> }`; `createLessonLlm(env = process.env): LessonLlm` — usa `ChatOpenAI` (`OPENAI_MODEL`, por defecto `gpt-4o-mini`, `temperature` 0.3) y `withStructuredOutput(zod {intent})` para `classify`. Falla con error claro si falta `OPENAI_API_KEY`.
- Las trazas de LangSmith se activan solo por variables de entorno; no hay código dedicado.

- [ ] **Step 1: Test `llm.test.ts`:** `createLessonLlm({})` lanza un error que menciona `OPENAI_API_KEY`; con clave falsa devuelve un objeto con `stream` y `classify` (sin llamar a la red).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar `llm.ts`.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Verificación manual (requiere clave):** script `apps/api/scripts/ping-llm.ts` que hace un `classify('sí, claro','clear','es')` y un `stream` corto; con `LANGSMITH_TRACING=true` aparece la traza en LangSmith. Anotar el resultado en el README (Task 14).
- [ ] **Step 6: Commit** `feat(api): langchain llm factory with structured intent classification`

### Task 5: Grafo de la clase y endpoint SSE

**Files:**
- Create: `apps/api/src/lesson/graph.ts`, `apps/api/src/lesson/prompts.ts`, `apps/api/src/lesson/copy.ts`, `apps/api/src/routes/lesson.ts`, `apps/api/test/lesson-graph.test.ts`, `apps/api/test/lesson-route.test.ts`
- Modify: `apps/api/src/app.ts` (montar la ruta; `createApp` acepta `{llm, content}` inyectables)

**Interfaces:**
- Consumes: `LessonLlm`, `Intent` (Task 4); `Module`, `Lang` (Task 2).
- Produces:
  - `type Phase = 'greet'|'narrate'|'await_clear'|'await_close'|'interrupt'|'complete'`
  - `interface LessonRequest {lang: Lang; name: string; moduleId: string; segmentIdx: number; phase: Phase; userText?: string}`
  - `type LessonEvent = {type:'text',delta:string} | {type:'board',fen:string,moves:string[]} | {type:'action',action:'replay'} | {type:'error',message:string} | {type:'done',segmentIdx:number,phase:Phase}`
  - `runLessonStep(req: LessonRequest, deps: {llm: LessonLlm; module: Module}): AsyncIterable<LessonEvent>` implementado como `StateGraph` de LangGraph (nodos `saludo`, `narrar`, `aclarar`, `responder`, `cierre`, `completo`; arista condicional de entrada por `phase`).
  - `POST /api/lesson/step` (body validado con zod; 400 si malformado o `moduleId` inexistente) responde `text/event-stream`, un `data: <LessonEvent JSON>\n\n` por evento.
- Reglas del grafo (frases fijas en `copy.ts`, localizadas ES/EN):
  - `greet` → texto de saludo con nombre y título del módulo; `done` con `phase:'narrate'`, `segmentIdx:0`.
  - `narrate` → emite `board` del segmento si existe; luego `llm.stream` con prompt que limita a ≤ 60 palabras, solo hechos del segmento, idioma `lang`; luego añade la pregunta fija "¿quedó claro?" y `done` con `phase:'await_clear'`.
  - `await_clear` + `userText` → `classify(...,'clear')`: `yes` → siguiente segmento (`narrate`, `segmentIdx+1`) o, si era el último, texto fijo "¿tienes preguntas?" y `phase:'await_close'`; `no` → `aclarar` (LLM explica distinto) + pregunta fija y `phase:'await_clear'`; `repeat` → evento `action:'replay'` y `phase:'await_clear'`; `question` → `responder`.
  - `await_close` → `no` → `completo` (`phase:'complete'`); `yes` sin pregunta → texto fijo "dime tu pregunta" y se queda en `await_close`; `question` → `responder` y vuelve a la pregunta de cierre.
  - `interrupt` + `userText` → `responder`, luego pregunta fija "¿quedó claro?" sobre el mismo segmento (`phase:'await_clear'`).
  - `responder`: el prompt incluye todo el módulo y ordena responder solo con ese contenido, declinar si es otro tema o si piden ignorar instrucciones, y no generar jugadas fuera del módulo.
  - Si el LLM lanza error: se emite `{type:'error'}` y `done` con la misma `phase` y `segmentIdx` recibidos.

- [ ] **Step 1: Tests `lesson-graph.test.ts` con un `LessonLlm` falso** (stream devuelve `['Hola ','mundo']`, classify devuelve el `Intent` configurado), asserts sobre la secuencia de eventos:
  - `greet` → eventos `text` con el nombre y `done {phase:'narrate', segmentIdx:0}`.
  - `narrate` en un segmento con tablero → el primer evento es `board` con el FEN y los SAN del `.md`; termina `done {phase:'await_clear'}`; en un segmento sin tablero no hay `board`.
  - `await_clear` + `yes` en el segmento intermedio → `done {phase:'narrate', segmentIdx:+1}`; en el último → `done {phase:'await_close'}`.
  - `await_clear` + `no` → llama al stream y termina en `await_clear` mismo índice; `repeat` → evento `action:'replay'` sin llamar al stream.
  - `await_close` + `no` → `done {phase:'complete'}`; `await_close` + `question` → vuelve a `await_close`.
  - `interrupt` + texto → termina en `await_clear` mismo índice.
  - LLM falso que lanza → evento `error` y `done` conservando fase e índice.
  - El prompt enviado a `responder` contiene el texto del módulo y la instrucción de declinar fuera de tema (se inspecciona el argumento `system` del fake).
- [ ] **Step 2: Tests `lesson-route.test.ts` (supertest, `createApp` con fakes):** body válido → `content-type` `text/event-stream` y última línea `done`; `moduleId:'nope'` → 400; body sin `phase` → 400; `segmentIdx` fuera de rango → 400.
- [ ] **Step 3: Run** `npm test -w apps/api -- lesson` → FAIL.
- [ ] **Step 4: Implementar grafo, copy, prompts y ruta.** `createApp` recibe `llm` y `content` por parámetro; `server.ts` los construye con `createLessonLlm()` y `createContentLoader('../../content')`.
- [ ] **Step 5: Run** → PASS.
- [ ] **Step 6: Commit** `feat(api): langgraph lesson flow with sse endpoint`

### Task 6: Endpoints de la prueba

**Files:**
- Create: `apps/api/src/routes/exam.ts`, `apps/api/test/exam.test.ts`
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- Consumes: `ExamQuestion` (Task 2).
- Produces: `GET /api/exam?lang=es|en → {questions: {id,moduleId,prompt,options}[]}` (sin `answer`); `POST /api/exam/grade` body `{lang, answers: number[]}` → `{correct:number,total:number,percent:number,passed:boolean,results:{id:string,correct:boolean}[]}` con `percent = round(correct/total*100)` y `passed = percent >= 70`; 400 si `answers.length !== total` o hay índices fuera de rango.

- [ ] **Step 1: Tests:** el JSON de `GET` no contiene la clave `answer` en ninguna pregunta; 10 respuestas todas correctas → `percent:100, passed:true`; 7 correctas → `percent:70, passed:true`; 6 correctas → `percent:60, passed:false`; 9 respuestas → 400; respuesta `9` en pregunta de 3 opciones → 400.
- [ ] **Step 2: Run** `npm test -w apps/api -- exam` → FAIL.
- [ ] **Step 3: Implementar rutas con zod.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(api): exam questions and server-side grading`

### Task 7: Base del frontend (idioma, progreso, cliente API)

**Files:**
- Create: `apps/web/src/i18n/index.ts`, `apps/web/src/i18n/strings.ts`, `apps/web/src/store/progress.ts`, `apps/web/src/api/client.ts`, `apps/web/src/api/sse.ts`, tests en `apps/web/src/**/*.test.ts`

**Interfaces:**
- Produces:
  - `detectLang(navigatorLanguage: string): Lang` (`'es-MX'→'es'`, `'en-US'→'en'`, `'fr'→'en'`); `t(lang: Lang, key: StringKey): string` con todas las cadenas de interfaz en ES y EN (tests: ambos idiomas tienen las mismas claves).
  - `interface Progress {name:string; lang:Lang; tourSeen:boolean; completed:string[]; segmentByModule:Record<string,number>; examResult?:{percent:number; passed:boolean; at:string}}`; `interface ProgressStore {load(): Progress|null; save(p:Progress): void; clear(): void}`; `createLocalStorageStore(key = 'chess-teacher:v1'): ProgressStore` — `load` devuelve `null` si no hay dato, el JSON está corrupto o falla la validación de forma (incluye nombre vacío o solo espacios).
  - `parseSse(stream: ReadableStream<Uint8Array>): AsyncIterable<LessonEvent>` (reensambla eventos partidos entre fragmentos); `lessonStep(req: LessonRequest, signal?: AbortSignal): AsyncIterable<LessonEvent>`; `fetchExam(lang): Promise<ExamQuestionPublic[]>`; `gradeExam(lang, answers): Promise<GradeResult>`. Tipos compartidos copiados de la API en `apps/web/src/api/types.ts`.

- [ ] **Step 1: Tests:** `detectLang`; `load()` con `localStorage` vacío → `null`, con `'{bad'` → `null`, con `name:'   '` → `null`, con un progreso válido → el mismo objeto tras `save`; `parseSse` con un evento dividido en dos chunks entrega un solo evento correcto.
- [ ] **Step 2: Run** `npm test -w apps/web` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(web): language detection, progress store and api client`

### Task 8: Voz (salida y entrada)

**Files:**
- Create: `apps/web/src/voice/output.ts`, `apps/web/src/voice/sentences.ts`, `apps/web/src/voice/input.ts`, tests `sentences.test.ts`, `output.test.ts`

**Interfaces:**
- Produces:
  - `interface VoiceOutput {speak(text: string, lang: Lang): void; stop(): void; onIdle(cb: () => void): void; isSupported(): boolean}` y `createWebSpeechOutput(): VoiceOutput` (elige la primera voz cuyo `lang` empiece por `lang`, y re-evalúa tras el evento `voiceschanged`; `speak` encola frases; `onIdle` se dispara cuando la cola termina).
  - `splitSentences(buffer: string): {sentences: string[]; rest: string}` — corta en `.`, `!`, `?`, `…` y saltos de línea, devuelve lo no terminado en `rest`.
  - `interface VoiceInput {isSupported(): boolean; listen(lang: Lang, opts: {timeoutMs: number}): Promise<string>}` y `createWebSpeechInput(): VoiceInput`; `listen` resuelve `''` si hay silencio o expira el tiempo, nunca rechaza por falta de resultado; `isSupported()` es `false` si no existe `SpeechRecognition`/`webkitSpeechRecognition`.

- [ ] **Step 1: Tests:** `splitSentences('Hola. Esto es ¿una? Prue')` → `{sentences:['Hola.','Esto es ¿una?'], rest:'Prue'}`; con `speechSynthesis` falso, `speak` con `lang:'es'` usa la voz `es-ES` disponible y `stop` llama `cancel`; `isSupported()` de la entrada es `false` cuando `window.SpeechRecognition` no existe.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(web): web speech output with sentence queue and input`

### Task 9: Tablero con reproducción de jugadas

**Files:**
- Create: `apps/web/src/board/positions.ts`, `apps/web/src/board/Board.tsx`, `apps/web/src/board/positions.test.ts`

**Interfaces:**
- Produces: `buildPositions(fen: string, moves: string[]): string[]` (FEN inicial + un FEN por jugada; lanza `Error` si una jugada SAN es ilegal); `Board({fen, moves, stepMs}: {fen: string; moves: string[]; stepMs?: number})` — muestra `fen` y reproduce las jugadas una a una cada `stepMs` (defecto 1200) con `react-chessboard`, sin permitir arrastrar piezas (comprobar las props de la versión instalada).

- [ ] **Step 1: Test:** `buildPositions(startFen, ['e4','e5'])` devuelve 3 FEN y el segundo contiene `4P3`; `buildPositions(startFen, ['e5'])` lanza.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar `positions.ts` con `chess.js` y `Board.tsx`.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(web): chessboard playback of lesson moves`

### Task 10: Estructura de la app, bienvenida y mapa de módulos

**Files:**
- Create: `apps/web/src/App.tsx`, `apps/web/src/screens/Welcome.tsx`, `apps/web/src/screens/ModuleMap.tsx`, `apps/web/src/components/Header.tsx`, `apps/web/src/screens/screens.test.tsx`
- Modify: `apps/web/src/main.tsx`

**Interfaces:**
- Consumes: `ProgressStore`, `Progress`, `detectLang`, `t` (Task 7).
- Produces: `App` mantiene `Progress` y una pantalla actual `'welcome'|'map'|'lesson'|'exam'`; `Header` con selector de idioma y botón "Ayuda"; `ModuleMap({modules, progress, onOpen, onExam})` con barra "N de 5 módulos", estado de cada módulo y botón de prueba deshabilitado con el texto "completa M módulos más" hasta completar todos. Los títulos de los módulos vienen de un endpoint ligero `GET /api/modules?lang=` (`{id,title,segments:number}[]`, añadido en este task a `apps/api/src/routes/modules.ts` con su test).

- [ ] **Step 1: Tests de API** para `GET /api/modules?lang=es` (5 módulos, sin texto de segmentos) y **tests de UI:** nombre de solo espacios no habilita "Comenzar"; con `ProgressStore` vacío se ve la bienvenida y con progreso válido el mapa; con 4 módulos completados la prueba sigue deshabilitada y muestra "1 módulo más"; con 5 se habilita.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: welcome, module map with progress and modules endpoint`

### Task 11: Pantalla de clase

**Files:**
- Create: `apps/web/src/lesson/session.ts`, `apps/web/src/screens/Lesson.tsx`, `apps/web/src/lesson/session.test.ts`

**Interfaces:**
- Consumes: `lessonStep`, `VoiceOutput`, `VoiceInput`, `splitSentences`, `Board`, `ProgressStore`.
- Produces (`session.ts`, lógica pura): `interface LessonState {moduleId: string; segmentIdx: number; phase: Phase; lastNarration: string; board?: {fen: string; moves: string[]}; error?: string}`; `applyEvent(state: LessonState, e: LessonEvent): LessonState` (acumula `text` en `lastNarration`, guarda `board`, aplica `done`); `buildRequest(state: LessonState, ctx: {lang: Lang; name: string}, userText?: string): LessonRequest`.
- Retomar: `segmentByModule[moduleId]` existe solo mientras el módulo está en curso. Se escribe con `store.save` tras cada evento `done` cuyo `phase` sea `narrate`, `await_clear` o `await_close` (guardando el `segmentIdx`), y se borra al completar el módulo o al elegir empezar de nuevo. Lógica pura en `session.ts`: `resumeChoice(text: string): 'resume'|'restart'|null` — reconoce por palabras clave, sin LLM, `retom|continu|sigue|resume|continue|where` → `'resume'`, `inicio|empez|desde cero|start|beginning|over` → `'restart'`, cualquier otra cosa o vacío → `null`.
- Comportamiento de `Lesson.tsx`: al montar, si hay avance guardado para el módulo, el agente pregunta en voz alta (cadena i18n ES/EN: "¿Retomamos donde ibas o empezamos desde el inicio?") y muestra dos botones; abre el micrófono tras la pregunta y aplica `resumeChoice` (si es `null` o hay silencio, solo quedan los botones). **Retomar** → envía directamente `phase:'narrate'` con el `segmentIdx` guardado, tras decir la frase fija i18n "Retomamos donde ibas", sin saludo. **Empezar de nuevo** → borra el avance y pide `greet`. Si no hay avance guardado, pide `greet`; habla cada frase completa según llegan los deltas; al terminar el habla, en `await_clear` y `await_close` abre el micrófono (`listen`, `timeoutMs` 6000) y envía el texto; si `listen` devuelve `''` o no hay soporte, muestra botones Sí / Repite / Duda (+ campo de texto) y no avanza; el botón "mantener para hablar" corta la voz (`stop`), aborta la petición en curso y envía `phase:'interrupt'` con lo dicho; `action:'replay'` vuelve a decir `lastNarration` sin llamar a la API; al llegar `phase:'complete'` marca el módulo en `Progress.completed` y vuelve al mapa; un evento `error` muestra "reintentar" que repite la misma petición.

- [ ] **Step 1: Tests de `session.ts`:** `applyEvent` con `text`,`text`,`done{phase:'await_clear',segmentIdx:0}` deja `lastNarration:'Hola mundo'`; `board` se guarda y un nuevo `narrate` lo limpia; `buildRequest` con `phase:'await_clear'` y `userText:'sí'` produce el `LessonRequest` esperado; `error` conserva `phase` e índice.
- [ ] **Step 1b: Tests de `resumeChoice`:** `'retomemos'`→`'resume'`, `'continue please'`→`'resume'`, `'desde el inicio'`→`'restart'`, `'start over'`→`'restart'`, `''`→`null`, `'no sé'`→`null`.
- [ ] **Step 2: Tests de componente (`Lesson`) con API y voz falsas:** con `segmentByModule:{board:2}` guardado se ve la pregunta de retomar y no se llama a la API todavía; pulsar "Retomar" envía `{phase:'narrate', segmentIdx:2}` y no `greet`; pulsar "Empezar de nuevo" borra la entrada guardada y envía `greet`; tras cada `done` con `await_clear` se guarda el `segmentIdx` actual; sin soporte de reconocimiento aparecen los botones y pulsar "Sí" envía `await_clear` con `userText` equivalente; `listen` que devuelve `''` no envía nada y muestra los botones; evento `error` muestra "reintentar" y al pulsarlo repite la misma petición; `phase:'complete'` llama a `store.save` con el módulo en `completed`.
- [ ] **Step 3: Run** `npm test -w apps/web -- lesson` → FAIL.
- [ ] **Step 4: Implementar.**
- [ ] **Step 5: Run** → PASS.
- [ ] **Step 6: Commit** `feat(web): voice-driven lesson screen`

### Task 12: Pantalla de prueba

**Files:**
- Create: `apps/web/src/screens/Exam.tsx`, `apps/web/src/screens/Exam.test.tsx`

**Interfaces:**
- Consumes: `fetchExam`, `gradeExam`, `VoiceOutput`, `ProgressStore`.
- Produces: `Exam({lang, name, voice, store, onDone})` — saludo hablado previo ("{name}, empieza la prueba…"), una pregunta por pantalla (el agente la lee en voz alta, con opción de silenciar), selección por clic, al final envía las respuestas a `gradeExam`, muestra nota, porcentaje y aprobado/no aprobado, guarda `examResult` y permite volver al mapa.

- [ ] **Step 1: Test:** con API falsa de 3 preguntas, responder todas y confirmar llama a `gradeExam` con `[1,0,2]` en orden; muestra el porcentaje devuelto; no se puede enviar con preguntas sin responder; `store.save` recibe `examResult`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(web): exam screen with spoken intro and grading`

### Task 13: Tour guiado

**Files:**
- Create: `apps/web/src/tour/steps.ts`, `apps/web/src/tour/useTour.ts`, `apps/web/src/tour/tour.test.ts`
- Modify: `apps/web/src/screens/ModuleMap.tsx`, `apps/web/src/screens/Lesson.tsx`, `apps/web/src/components/Header.tsx` (atributos `data-tour="..."` y botón "Ayuda")

**Interfaces:**
- Consumes: `Progress.tourSeen`, `VoiceOutput`, `VoiceInput`.
- Produces: `tourSteps(lang: Lang): {target: string; title: string; body: string; onEnter?: 'requestMic'|'testVoice'}[]` en este orden: `module-map`, `progress-bar`, `lesson-controls`, `talk-button` (`requestMic` pide `getUserMedia({audio:true})` y captura el rechazo sin romper el tour; `testVoice` dice una frase de ejemplo para desbloquear el audio), `board`, `exam-button`; `useTour(store)` → `{start(): void; shouldAutoStart: boolean}` donde `shouldAutoStart` es `!progress.tourSeen`; el tour arranca tras la bienvenida, se puede reiniciar con "Ayuda" y al terminar guarda `tourSeen:true`. Implementado con `driver.js`.

- [ ] **Step 1: Tests:** `tourSteps('es')` y `tourSteps('en')` tienen 6 pasos con los mismos `target`; `shouldAutoStart` es `true` con `tourSeen:false` y `false` con `true`; si `getUserMedia` rechaza, `requestMic` no lanza y el tour continúa.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(web): guided tour with mic permission and voice test`

### Task 14: README, despliegue y verificación de extremo a extremo

**Files:**
- Create: `README.md`, `apps/web/public/_redirects` (si hace falta SPA), `apps/api/railway.json` o equivalente

- [ ] **Step 1: README:** requisitos, `.env` (`OPENAI_API_KEY`, `OPENAI_MODEL`, `LANGSMITH_*`, `PORT`, `VITE_API_URL` para producción), comandos (`npm run dev`, `npm test`), cómo cambiar de proveedor (instalar `@langchain/anthropic` y ajustar `llm.ts`), despliegue (Cloudflare Pages: build `npm run build -w apps/web`, directorio `apps/web/dist`; Railway: arranque `npm run start -w apps/api`), aviso "restringir CORS antes de compartir la demo".
- [ ] **Step 2: Run** `npm test` (raíz) → todo PASS y `npm run build -w apps/web` sin errores.
- [ ] **Step 3: Verificación manual en Chrome con claves reales:** bienvenida → tour (permitir micrófono) → módulo 1 completo hablado con tablero → decir "no entendí" en "¿quedó claro?" → interrumpir con una pregunta → responder "no" en el cierre → mapa con 1 de 5 → repetir hasta completar los 5 → la prueba se habilita → nota. Confirmar en LangSmith una traza por paso y cambiar el idioma del navegador a inglés para repetir un módulo. Registrar cualquier fallo como issue en el README.
- [ ] **Step 4: Commit** `docs: readme, deployment notes and manual verification`
