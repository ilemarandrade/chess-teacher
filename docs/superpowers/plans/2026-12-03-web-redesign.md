# Web redesign (neo-brutalist UI on Gemini Live) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the web app's screens with the canvas design (welcome, tour, module map, live-call lesson, exam) using `react-router` and Tailwind, where every visible element is backed by a real backend or Gemini Live function.

**Architecture:** `App.tsx` becomes a router (`createBrowserRouter`) with a shell route that owns progress/language/modules state and guards. Screens migrate one per task on top of small Tailwind UI components. The live call is a reducer (`callReducer`) plus a hook (`useLiveCall`) around the existing `startLiveSession`; the lesson screen is presentational.

**Tech Stack:** React 19, react-router, Tailwind CSS v4 (`@tailwindcss/vite`, no config file), Vite 8, vitest + Testing Library, Express + zod (API).

**Spec:** `docs/superpowers/specs/2026-12-03-web-redesign-design.md` (design canvas: https://claude.ai/artifact/78q2uFg6jLaPUh2uMRoiGN). Related: `2026-12-03-gemini-live-experiment-design.md`.

## Global Constraints

- Routes: `/`, `/tour`, `/modulos`, `/leccion/:moduleId`, `/prueba`. Guards: no progress → `/`; locked module or locked exam → `/modulos`; unknown path → `/`.
- Styling is Tailwind only: tokens in `@theme` inside `index.css`, utility classes in components, repeated class groups become React components (no `@apply`, no per-component CSS files, no new styling library). No `tailwind.config.js`.
- Tokens (from the canvas): ink `#1A1512`, cream `#F0D9B5`, paper `#FFFDF7`, tan `#B58863`, brown `#3B2416`; 3px borders; hard offset shadows; font Space Grotesk loaded by `<link>` in `index.html`.
- Every element must map to a real backend/Live function (see spec table). Not built: resume ("En curso · N de M vistas"), text mode ("Escribir"), voice picker/"Voz" header, Escuchando/Hablando/Pensando indicator, call test in the tour, exam pass-threshold text.
- Code, identifiers, comments and errors in English; user-facing text only through `t(lang, key)` with the SAME keys in `es` and `en` (existing i18n test enforces it).
- Keep on disk, unrouted: `lesson/*` (turn-based), `voice/*`, `tour/useTour.ts`, `live.html` + `live/experiment.tsx`.
- Every task ends green: from `apps/web` run `pnpm test`, `pnpm exec tsc -b`, `pnpm lint`; API tasks also `pnpm test` in `apps/api`. One commit per task; each commit message ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Commands run from `C:\Users\Ilemar\Documents\Developments\my-portfolio\chess-teacher\apps\web` (or `apps\api`), package manager `pnpm`.

## Review Focus

Inputs the spec implies but a happy-path build would miss, most likely first:

1. **Starting a call must be a user action, once.** React StrictMode mounts effects twice in dev: an auto-start would issue two credentials (budget burn) and browsers need a click before audio. Double-click on "Llamar" also must issue one token. (Task 7: hook tests + idle state.)
2. **Microphone denied must not cost a credential.** Ask for the mic before `fetchLiveToken`; denial shows the mic panel and Retry works. (Task 7.)
3. **Every 429 reason has its own message and an unknown reason falls back to the generic connection error.** (Task 7 mapping, Task 8 copy.)
4. **Leaving mid-call (Hang up, back to modules, unmount) stops mic, player and session exactly once.** No lit mic indicator, no second close. Language selector is disabled during a lesson. (Task 7.)
5. **Deep links and reloads:** `/leccion/<locked|unknown>` and `/prueba` with unfinished modules redirect to `/modulos`, but not while modules are still loading (no flash/redirect loop). Only `finished` completes a module; hanging up early never does. (Tasks 2 and 8.)

---

## File Structure

| Path (under `apps/web/src`) | Responsibility |
|---|---|
| `app/router.tsx`, `app/AppShell.tsx`, `app/guards.tsx`, `app/unlock.ts` | Routes, shared state (progress, lang, modules, voice), guards, unlock rules |
| `index.css` (+ `legacy.css` until Task 11) | Tailwind import, `@theme` tokens; old rules kept in `legacy.css` meanwhile |
| `ui/Button.tsx`, `Card.tsx`, `Chip.tsx`, `Segmented.tsx`, `Header.tsx` | Tailwind building blocks |
| `screens/Welcome.tsx`, `screens/ModuleMap.tsx`, `screens/Exam.tsx` | Migrated in place, same props where possible |
| `call/callState.ts`, `call/useLiveCall.ts`, `call/CallScreen.tsx`, `call/CallPanel.tsx`, `call/moveLabel.ts`, `call/formatClock.ts` | Live lesson: state machine, hook, screens |
| `tour/TourScreen.tsx`, `tour/MicTest.tsx`, `tour/levelMeter.ts` | New tour route |
| `live/controller.ts`, `live/session.ts`, `live/types.ts` | Small callback changes (Task 3) |

---

### Task 1: API returns module objectives

**Files:** Modify `apps/api/src/routes/modules.ts`, `apps/api/test/modules.test.ts`, `apps/web/src/api/types.ts`, `apps/web/src/screens/screens.test.tsx` (fixture).

**Interfaces:** Produces `ModuleInfo { id: string; title: string; segments: number; objectives: string[] }` (web) and `GET /api/modules` → `{ modules: ModuleInfo[] }`.

- [ ] **Step 1: Failing API test** in `modules.test.ts`: `GET /api/modules?lang=es` → first module `id === 'board'` and `objectives` equals `['Conocer el tablero', 'Reconocer las piezas']`; same with `lang=en` equals `['Know the board', 'Recognize the pieces']`.
- [ ] **Step 2:** In `apps/api` run `pnpm test -- modules` → FAIL (`objectives` undefined).
- [ ] **Step 3:** Add `objectives: m.objectives` to the mapped object in `modulesRouter` (the loader already returns it).
- [ ] **Step 4:** Add `objectives: string[]` to `ModuleInfo`; run `pnpm exec tsc -b` in `apps/web`, fix every fixture it flags (`screens.test.tsx` fixture gets `objectives: []`).
- [ ] **Step 5:** `pnpm test` in both apps → PASS. Commit `feat(api): include module objectives`.

### Task 2: Router, Tailwind, shell and guards

**Files:** Create `app/router.tsx`, `app/AppShell.tsx`, `app/guards.tsx`, `app/unlock.ts`, `app/unlock.test.ts`, `app/router.test.tsx`, `legacy.css`; modify `App.tsx`, `main.tsx`, `index.css`, `index.html`, `vite.config.ts`, `package.json`.

**Interfaces:**
- Produces `isLocked(modules: ModuleInfo[], completed: string[], id: string): boolean` (first module never locked; completed never locked; unknown id → true) and `allCompleted(modules: ModuleInfo[], completed: string[]): boolean` (false for empty list).
- Produces `type ShellContext = { progress: Progress | null; lang: Lang; modules: ModuleInfo[] | null; update(next: Progress): void; startAccount(name: string): void; changeLang(l: Lang): void; voice: VoiceOutput; input: VoiceInput }` and `useShell(): ShellContext` (typed `useOutletContext`).
- Produces `createAppRouter(deps: { store: ProgressStore; loadModules(lang: Lang): Promise<ModuleInfo[]> }, initialEntries?: string[])` → memory router when `initialEntries` given, browser router otherwise. `App` props become `{ store?, loadModules?, initialEntries? }` with the current defaults.
- Guards (route elements): `RequireProgress`, `RequireUnlocked` (reads `:moduleId`; renders the loading text while `modules === null`), `RequireExamOpen` (same wait).

- [ ] **Step 1: Failing tests.** `unlock.test.ts`: first module open; `b` locked until `a` completed; completed `c` open even if `b` is not; unknown id locked; `allCompleted` true only when every id is completed and false for `[]`. `router.test.tsx` builds routers with `createAppRouter(deps, [path])`, renders `<RouterProvider>`, awaits and asserts `router.state.location.pathname`: `/modulos` without progress → `/`; `/` with progress → `/modulos`; `/leccion/mate-draw` with `completed: []` → `/modulos` once modules load; `/leccion/board` stays; `/leccion/board` with a never-resolving `loadModules` stays (no redirect); `/prueba` with 4 of 5 completed → `/modulos`, with all 5 stays; `/nope` → `/`.
- [ ] **Step 2:** `pnpm test -- app/` → FAIL (modules missing).
- [ ] **Step 3: Install.** `pnpm add react-router` and `pnpm add -D tailwindcss @tailwindcss/vite`. If pnpm warns that `@tailwindcss/vite` does not accept Vite 8, pin the newest release whose peer range does and say so in the commit message.
- [ ] **Step 4: Tailwind.** Add the plugin in `vite.config.ts`; `index.css` becomes `@import "tailwindcss";` plus `@theme { --color-ink: #1A1512; --color-cream: #F0D9B5; --color-paper: #FFFDF7; --color-tan: #B58863; --color-brown: #3B2416; --shadow-card: 6px 6px 0 #1A1512; --shadow-btn: 5px 5px 0 #B58863; --font-sans: 'Space Grotesk', system-ui, sans-serif; }`; move the old rules to `legacy.css` and import it in `main.tsx`; add the Space Grotesk `<link>` (400/500/700) to `index.html`.
- [ ] **Step 5: Implement `unlock.ts`, `guards.tsx`, `AppShell.tsx`** (move the state logic out of today's `App.tsx` unchanged: progress, lang, modules loading, `update`, `changeLang`, voice/input, old tour auto-start; renders the existing `Header` and an `<Outlet context>` and disables the language select when the path starts with `/leccion`), and `router.tsx` with these routes: `/` → existing `Welcome` (redirect to `/modulos` when progress exists; `onStart` calls `startAccount` then navigates to `/modulos`); `/modulos` → existing `ModuleMap` (`onOpen` navigates to `/leccion/:id`, `onExam` to `/prueba`); `/leccion/:moduleId` → existing turn-based `Lesson` (`onExit` navigates to `/modulos`); `/prueba` → existing `Exam` (`onDone` navigates to `/modulos`); `*` → redirect `/`. `ModuleMap` should use `isLocked`.
- [ ] **Step 6:** `pnpm test` (the existing `App` tests must keep passing), `pnpm exec tsc -b`, `pnpm lint`; then `pnpm build` and confirm `grep -l "color-ink" dist/assets/*.css` finds the token. PASS.
- [ ] **Step 7:** Commit `feat(web): react-router, tailwind tokens, shell and guards`.

### Task 3: Live callbacks for board label and segment

**Files:** Modify `live/types.ts`, `live/controller.ts`, `live/session.ts`, `live/experiment.tsx`, `live/controller.test.ts`, `live/session.test.ts`; create `call/moveLabel.ts`, `call/moveLabel.test.ts`.

**Interfaces:**
- Produces in `live/types.ts`: `interface BoardState { fen: string; moves: string[]; applied: number }`.
- `ControllerOptions.onBoard(b: BoardState | undefined)` and new `onSegment(index: number): void`; same two on `LiveSessionDeps`. The controller calls `onBoard`+`onSegment(0)` once at creation (board of segment 0 with `applied: 0`, or `undefined` if it has no demo) and again after each successful `next_segment`; `move` still calls `onBoard` after applying.
- Produces `moveLabel(b: BoardState): { kind: 'start'; total: number } | { kind: 'move'; n: number; total: number; san: string }` (`applied === 0` → start; else `n = applied`, `san = moves[applied - 1]`).

- [ ] **Step 1: Failing tests.** `moveLabel.test.ts`: `{fen:'x',moves:['e4','e5','Nf3'],applied:0}` → `{kind:'start',total:3}`; `applied:2` → `{kind:'move',n:2,total:3,san:'e5'}`. In `controller.test.ts`: creating a controller on segments `[ {board:{fen:'F0',moves:['e4']}}, {} ]` calls `onBoard` once with `{fen:'F0',moves:['e4'],applied:0}` and `onSegment` with `0`; a correct `move` reports `{fen:'F0',moves:['e4'],applied:1}`; `next_segment` calls `onSegment(1)` and `onBoard(undefined)`. In `session.test.ts`: `onSegment` and the new `onBoard` payload are forwarded.
- [ ] **Step 2:** `pnpm test -- live call` → FAIL.
- [ ] **Step 3: Implement** `moveLabel`, the `BoardState` type and the controller/session changes. Update existing tests whose `onBoard` call counts or payloads change. In `experiment.tsx` pass `onBoard: setBoard`, `onSegment: () => {}` and delete `movesFor`.
- [ ] **Step 4:** In `docs/superpowers/specs/2026-12-03-web-redesign-design.md` change the table row to `onBoard({fen, moves, applied})` and the label to be derived with `moveLabel`.
- [ ] **Step 5:** `pnpm test`, `pnpm exec tsc -b`, `pnpm lint` → PASS. Commit `feat(web): board state and segment callbacks for the live call`.

### Task 4: Tailwind UI components

**Files:** Create `ui/Button.tsx`, `ui/Card.tsx`, `ui/Chip.tsx`, `ui/Segmented.tsx`, `ui/Header.tsx`, `ui/ui.test.tsx`.

**Interfaces (produces):**
- `Button(props: ButtonHTMLAttributes & { variant?: 'primary' | 'secondary' | 'danger'; size?: 'md' | 'sm' })`, default `type="button"`; `LinkButton(props: LinkProps & { variant?: ...; size?: ... })` built on react-router `Link`.
- `Card(props: HTMLAttributes<HTMLElement> & { as?: 'section' | 'div' | 'article' })`.
- `Chip({ tone, children })`, `tone: 'solid' | 'accent' | 'locked' | 'plain'`.
- `Segmented({ total, filled, current, label }: { total: number; filled: number; current?: number; label: string })`: `role="img"`, `aria-label={label}`, each cell has `data-state="filled" | "current" | "empty"`.
- `Header({ lang, onLang, langDisabled, onHelp }: { lang: Lang; onLang(l: Lang): void; langDisabled?: boolean; onHelp?: () => void })`: logo + title (`appTitle`), language `<select aria-label={t(lang,'language')}>`, optional Help button (`help`). No voice controls.

- [ ] **Step 1: Failing tests** in `ui.test.tsx`: Button defaults to `type="button"`, fires `onClick`, respects `disabled`; `Segmented total=5 filled=2 current=2` has 2 `filled`, 1 `current`, 2 `empty` cells and the given accessible name; Header calls `onLang('en')` when the select changes, disables the select when `langDisabled`, and renders no Help button without `onHelp`.
- [ ] **Step 2:** `pnpm test -- ui/` → FAIL.
- [ ] **Step 3: Implement** the components with Tailwind classes using the tokens (3px ink borders, hard shadows, min 44px touch targets, visible focus ring).
- [ ] **Step 4:** run the three checks → PASS. Commit `feat(web): tailwind ui components`.

### Task 5: Welcome screen (`/`)

**Files:** Modify `screens/Welcome.tsx`, `app/AppShell.tsx` (use `ui/Header`), `i18n/strings.ts` if copy is needed.

**Interfaces:** `Welcome({ lang, onStart(name: string): void })` unchanged. `AppShell` now renders `ui/Header` (`onHelp` only when there is progress; for now it still launches the old tour).

- [ ] **Step 1:** The existing Welcome tests (blank name disables Start; trimmed name) are the safety net. Add one: heading `welcomeTitle` is rendered and the decorative chess motif is `aria-hidden`.
- [ ] **Step 2:** `pnpm test -- screens` → the new test FAILS.
- [ ] **Step 3: Implement** the canvas layout (hero text, name field with `<label>`, primary Start button, decorative piece row) with `Card`/`Button`.
- [ ] **Step 4:** run the three checks → PASS. Commit `feat(web): welcome screen`.

### Task 6: Module map (`/modulos`)

**Files:** Modify `screens/ModuleMap.tsx`, `i18n/strings.ts`, `screens/screens.test.tsx`.

**Interfaces:** `ModuleMap({ lang, modules, progress, onOpen, onExam })` unchanged (keep `data-tour` attributes until Task 10). New keys (es from canvas, en translated): `lessonsCount` "{n} lecciones", `moduleStart` "Empezar", `moduleReview` "Repasar", `moduleLockedTip` "Completa el módulo {n} para desbloquear este módulo.", `examCardTitle` "Prueba final", `examCardText` "Demuestra lo que aprendiste.", `modulesProgressLabel` "{done} de {total} módulos completados".

- [ ] **Step 1: Failing tests:** a module card shows title, objectives joined with " · " and "3 lecciones"; a completed module shows "Repasar" and stays enabled; the next open module shows "Empezar" (never "En curso"); a locked card is `aria-disabled` and its tip names the previous module number; progress `Segmented` label equals the `modulesProgressLabel` text; the exam card keeps the existing lock texts and shows the saved result line when `progress.examResult` exists.
- [ ] **Step 2:** `pnpm test -- screens` → FAIL.
- [ ] **Step 3: Implement** with `Card`, `Chip`, `Segmented`; completed and open cards are buttons that call `onOpen(id)`.
- [ ] **Step 4:** checks → PASS. Commit `feat(web): module map with objectives`.

### Task 7: Live call state, hook and lesson screen

**Files:** Create `call/callState.ts`, `call/callState.test.ts`, `call/useLiveCall.ts`, `call/useLiveCall.test.ts`, `call/CallScreen.tsx`, `call/CallScreen.test.tsx`, `call/formatClock.ts`, `call/formatClock.test.ts`, `app/LessonRoute.tsx`; modify `app/router.tsx` (`/leccion/:moduleId` → `LessonRoute`), `i18n/strings.ts`.

**Interfaces (produces):**
```ts
type CallFailure = 'mic' | 'connection' | 'cut' | 'limit_daily' | 'limit_global' | 'cooldown'
type CallEnd = 'finished' | 'off_topic_limit' | 'time_limit'
interface CallState {
  phase: 'idle' | 'connecting' | 'in_call' | 'ended' | 'failed'
  step: 1 | 2 | 3            // connecting: 1 mic permission, 2 token + connect, 3 waiting for the tutor
  board?: BoardState; segment: number; segmentCount: number
  strikes: number            // 0..3
  secondsLeft: number; muted: boolean
  caption?: { role: 'student' | 'tutor'; text: string }
  endReason?: CallEnd; failure?: CallFailure
}
type CallAction =
  | { type: 'start' } | { type: 'micGranted' } | { type: 'connected'; segmentCount: number; secondsLeft: number }
  | { type: 'tutorSpoke' } | { type: 'board'; board?: BoardState } | { type: 'segment'; index: number }
  | { type: 'strike'; count: number } | { type: 'tick'; secondsLeft: number }
  | { type: 'caption'; role: 'student' | 'tutor'; text: string } | { type: 'muted'; muted: boolean }
  | { type: 'closed'; reason: 'finished' | 'off_topic_limit' | 'time_limit' | 'hangup' | 'error' }
  | { type: 'failed'; failure: CallFailure }
declare const initialCallState: CallState
declare function callReducer(s: CallState, a: CallAction): CallState
interface CallDeps { fetchLiveToken: typeof fetchLiveToken; startMicrophone: typeof startMicrophone; createPlayer: typeof createPlayer; startLiveSession: typeof startLiveSession }
declare function useLiveCall(p: { lang: Lang; name: string; moduleId: string }, deps?: CallDeps):
  { state: CallState; start(): void; hangUp(): void; setMuted(m: boolean): void }
declare function formatClock(totalSeconds: number): string   // 760 → "12:40", 5 → "00:05"
CallScreen(props: { lang: Lang; title: string; call: ReturnType<typeof useLiveCall>; onExit(): void })
```
`deps` defaults to the real implementations; the hook supplies `GEMINI_LIVE_PRICES`, `postTrace`, `createGeminiTransport` to `startLiveSession` itself.

Reducer rules: `closed` after a `failed` is ignored; `closed('error')` → `failed` with `connection` when `phase==='connecting'`, else `cut`; `closed('hangup')` → `ended` with no `endReason`; the other reasons → `ended` + `endReason`; `strike` count is clamped to 3; `tutorSpoke` moves `connecting` → `in_call`.

Hook rules: `start()` is a no-op unless `phase==='idle'` (or after `failed`/`ended` for retry); order is `startMicrophone` → `fetchLiveToken` → `createPlayer` + `startLiveSession` (the mic chunk callback sends only while not muted and a session exists); token errors `limit:ip_limit` → `limit_daily`, `limit:global_limit` → `limit_global`, `limit:cooldown` → `cooldown`, anything else → `connection`; the first tutor audio or caption dispatches `tutorSpoke`; a 1 s timer dispatches `tick` from the token's `maxSessionSeconds`; unmount or `hangUp` stops the mic, closes the player and hangs up the session once.

- [ ] **Step 1: Failing reducer tests:** happy path idle → connecting(1) → micGranted(2) → connected(3) → tutorSpoke → `in_call`; `failed('mic')` then `closed('hangup')` stays `failed`; `closed('error')` is `connection` while connecting and `cut` in call; each of the three end reasons gives `ended`+`endReason`; `closed('hangup')` gives `ended` without `endReason`; strikes clamp at 3; `formatClock(760)==='12:40'`, `formatClock(5)==='00:05'`.
- [ ] **Step 2: Failing hook tests** (fake deps with `vi.fn()`; the fake `startLiveSession` stores the deps it received so the test can call `onClosed`, `onCaption`, `onBoard`): mic rejection → `failure 'mic'` and `fetchLiveToken` never called (Review Focus 2); rejecting with `Error('limit:ip_limit')`, `limit:global_limit`, `limit:cooldown`, `limit:weird` and a network error → `limit_daily`, `limit_global`, `cooldown`, `connection`, `connection` (Review Focus 3); calling `start()` twice synchronously issues one token (Review Focus 1); `hangUp()` stops mic and player and hangs up once; unmounting mid-call does the same exactly once (Review Focus 4); muted mic chunks are not sent to the session, unmuted ones are.
- [ ] **Step 3: Failing screen tests** (`call` prop built by hand, Spanish copy): `idle` shows a "Llamar al tutor" button that calls `start`; in call it shows the module title, "Lección 2 de 3" (from `segment`/`segmentCount`), the clock `12:40`, the board label "Jugada 2 de 3 · Ne7+" (or "Posición inicial"), the caption text inside an `aria-live="polite"` region, avisos with the right "Quedan N" text (0 → "Sin avisos", 1 → "Quedan 2 avisos", 2 → "Queda 1 aviso"); Mute toggles `aria-pressed` and calls `setMuted`; "Ocultar tablero" removes the board and flips its label; "Colgar" calls `hangUp` then `onExit`; no "Escribir" button exists.
- [ ] **Step 4:** `pnpm test -- call` → FAIL.
- [ ] **Step 5: Implement** `callState.ts`, `formatClock.ts`, `useLiveCall.ts` (a `useReducer` plus refs for session/mic/player; `deps` injected), `CallScreen.tsx` using `Board`, `Card`, `Chip`, `Segmented`, `Button`, and `LessonRoute` (finds the module in the shell context, wraps `useLiveCall`, `onExit` → `/modulos`). New keys (es from the canvas `Leccion.dc.html`, en translated): `callStart`, `callLessonOf` "Lección {n} de {total}", `callTimeLeft` "Quedan {time} min", `callWarnings` "Avisos", `warningsNone`, `warningsLeft2`, `warningsLeft1`, `warningsClosed`, `warningsHint` "por preguntas fuera del ajedrez", `boardStart`, `boardMove` "Jugada {n} de {total} · {san}", `captionsTutor`, `muteMic`, `unmuteMic`, `hideBoard`, `showBoard`, `hangUp`.
- [ ] **Step 6:** run the three checks → PASS. Commit `feat(web): live lesson call`.

### Task 8: Connecting, failure and ending panels; module completion

**Files:** Create `call/CallPanel.tsx`, `call/CallPanel.test.tsx`; modify `call/CallScreen.tsx`, `call/CallScreen.test.tsx`, `store/progress.ts`, `store/progress.test.ts`, `app/LessonRoute.tsx`, `i18n/strings.ts`.

**Interfaces:**
- Produces `completeModule(p: Progress, moduleId: string): Progress` in `store/progress.ts`: adds the id once to `completed` and removes it from `segmentByModule`.
- Produces `CallPanel(props: { lang: Lang; failure?: CallFailure; end?: CallEnd; strikes: number; hasNext: boolean; moduleNumber: number; onRetry(): void; onBack(): void; onNext(): void })`.
- `CallScreen` shows the connecting steps (3 items, the current one has `aria-current="step"`) while `phase==='connecting'`, and `CallPanel` while `phase` is `failed` or `ended` with an `endReason`.

Panel contract (es copy from the canvas `Leccion.dc.html`; chips and buttons as designed): `mic` → "Reintentar micrófono" (`onRetry`) + back; `cut` and `connection` → "Reintentar" + back (`cut` also says the progress was kept); `limit_daily`, `limit_global`, `cooldown` → back only; `off_topic_limit` → back only, note "Avisos usados: 3 de 3"; `time_limit` → "Continuar módulo" (`onRetry`) + back; `finished` → "Siguiente módulo" (`onNext`, only when `hasNext`) + back.

- [ ] **Step 1: Failing tests.** `progress.test.ts`: `completeModule` adds once (idempotent) and drops that module's `segmentByModule` entry. `CallPanel.test.tsx`: one test per case above asserting the title, which buttons exist and which handler each calls (limits and faltas have no retry button). `CallScreen.test.tsx`: connecting at step 2 marks the second item `aria-current="step"`; `failed` renders the panel. Router-level test: a `finished` end marks the module completed in the saved progress and a manual `hangUp` does not (Review Focus 5).
- [ ] **Step 2:** `pnpm test -- call store` → FAIL.
- [ ] **Step 3: Implement.** `LessonRoute` calls `update(completeModule(progress, moduleId))` once when `state.endReason === 'finished'`; `onNext` navigates to the next module's `/leccion/:id`.
- [ ] **Step 4:** checks → PASS. Commit `feat(web): call states, errors and module completion`.

### Task 9: Exam and result (`/prueba`)

**Files:** Modify `screens/Exam.tsx`, `screens/screens.test.tsx` or the existing exam test file, `i18n/strings.ts`.

**Interfaces:** `Exam` props unchanged. New keys: `examCorrectOf` "{correct} de {total} correctas", `examAnswers` "Tus respuestas", `examLegend` "Oscuro: correcta · Punteado: incorrecta", `examGradeError` "No pudimos calificar tu prueba", `examLoadError` "No pudimos cargar la prueba". The result grid has one cell per `GradeResult.results` entry. The pass threshold text is not shown (the API owns the 70 %).

- [ ] **Step 1: Failing tests** (injected `loadExam`/`grade`): while answering, `Segmented` current equals the question index and options are radio inputs labelled A–D; on result the big percent, "8 de 10 correctas" and one grid cell per result (correct ones `data-correct="true"`) appear, with `examPassed` or `examFailed`; a rejected `grade` shows `examGradeError` and Retry resubmits the same answers; a rejected `loadExam` shows `examLoadError` and Retry reloads. All existing Exam tests stay green.
- [ ] **Step 2:** `pnpm test -- Exam` → FAIL.
- [ ] **Step 3: Implement** with the UI components, keeping real radio inputs and the "read aloud" checkbox.
- [ ] **Step 4:** checks → PASS. Commit `feat(web): exam screen and result`.

### Task 10: Tour route (`/tour`) with microphone level

**Files:** Create `tour/TourScreen.tsx`, `tour/MicTest.tsx`, `tour/levelMeter.ts`, `tour/levelMeter.test.ts`, `tour/TourScreen.test.tsx`; modify `app/router.tsx`, `app/AppShell.tsx`, `screens/Welcome` wiring, `i18n/strings.ts`.

**Interfaces (produces):**
- `rmsLevel(samples: Float32Array): number` (root mean square, 0 for empty).
- `HEARD_LEVEL = 0.05` and `startLevelMeter(onLevel: (level: number) => void): Promise<{ stop(): void }>` (`getUserMedia` + `AnalyserNode`).
- `MicTest(props: { lang: Lang; startMeter?: typeof startLevelMeter })`: level bars; after a level ≥ `HEARD_LEVEL` it shows `tourHeard` ("Te escucho"); a rejected meter shows the mic-denied message with a retry button.
- `TourScreen`: five steps (mic, mic test, board, progress, controls; keys `tourStepNTitle`/`tourStepNBody`, es from `Tour.dc.html`), Back/Next, Skip. Finish or skip → `update({ ...progress, tourSeen: true })` then `/modulos`.
- Routing: `/tour` requires progress; Welcome's `onStart` navigates to `/tour` when the new account has `tourSeen === false`; the header Help button navigates to `/tour`; the old `startTour` auto-start is removed from `AppShell`.

- [ ] **Step 1: Failing tests.** `levelMeter.test.ts`: `rmsLevel(new Float32Array([0,0,0])) === 0`, `rmsLevel(new Float32Array([1,-1,1,-1])) === 1`, `rmsLevel(new Float32Array([0.5,-0.5])) === 0.5`, `rmsLevel(new Float32Array([])) === 0`. `TourScreen.test.tsx`: a fake `startMeter` emitting `0.01` then `0.2` shows "Te escucho" only after the second; a rejected meter shows the denied message; Next walks to step 5 and the last button finishes; Skip sets `tourSeen`; a router test: Welcome start → `/tour`, finishing → `/modulos`, `/tour` without progress → `/`.
- [ ] **Step 2:** `pnpm test -- tour app` → FAIL.
- [ ] **Step 3: Implement** the files above and the routing changes.
- [ ] **Step 4:** checks → PASS. Commit `feat(web): tour route with microphone level`.

### Task 11: Responsive pass, accessibility and cleanup

**Files:** Delete `legacy.css` (and its import), `components/Header.tsx`, `components/Header.test.tsx`; modify the screens as needed, `apps/web/README.md`.

- [ ] **Step 1:** Delete the old Header and `legacy.css`; run `pnpm exec tsc -b` and `pnpm lint` and fix anything that still referenced them (unrouted turn-based code must still compile).
- [ ] **Step 2: Responsive/a11y checks by test or inspection:** every route renders without horizontal scroll at 390 px (single column below `md`, board scales to the container), icon-only buttons have `aria-label`, live regions exist for captions and connecting steps, visible focus on all buttons and links. Fix gaps found.
- [ ] **Step 3:** README: document the routes, that `createBrowserRouter` needs a host fallback to `index.html`, the Tailwind setup, and that `lesson/*`, `voice/*` and `live.html` are kept unrouted.
- [ ] **Step 4:** `pnpm test`, `pnpm exec tsc -b`, `pnpm lint`, `pnpm build` in `apps/web` and `pnpm test` in `apps/api` → PASS. Commit `chore(web): remove legacy styles and document the redesign`.
