# Canvas Fidelity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every screen of `apps/web` match its canvas board pixel for pixel (desktop 1280, mobile 390) while showing only data the backend and Gemini Live produce.

**Architecture:** Rewrite only markup and classes. Each screen is re-laid-out from its `docs/superpowers/specs/canvas/<Board>.dc.html` file: the CSS class values there are copied into Tailwind arbitrary utilities. The `ui/` components are aligned first because every screen uses them. Logic (`useLiveCall`, `callState`, guards, progress, i18n keys' meaning, API) stays as is.

**Tech Stack:** React 19, react-router, Tailwind v4 (`@theme static` in `src/index.css`), vitest + Testing Library, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-03-canvas-fidelity-design.md` (read it; its "Mapa canvas → datos reales" table and "Decisiones" bind every task).

## Global Constraints

- The canvas files in `docs/superpowers/specs/canvas/` are the source of truth for sizes, colors, fonts, icons and layout. Copy values; never approximate. Per-screen file beats `Main.dc.html`.
- Canvas class values (copied verbatim from `Inicio.dc.html`):
  - `.root{background:#F0D9B5;color:#1A1512}`
  - `.hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 28px;background:#FFFDF7;border-bottom:3px solid #1A1512}`
  - `.logo{…gap:10px;font-weight:700;font-size:20px}` `.mk{width:38px;height:38px;background:#1A1512;color:#F0D9B5;…font-size:26px}`
  - `.hb{…gap:8px;min-height:44px;padding:8px 14px;font-size:14px;font-weight:500;background:#FFFDF7;border:3px solid #1A1512;box-shadow:3px 3px 0 #1A1512}` `.hb:hover{background:#F0D9B5}` `.ic{width:44px;padding:0}`
  - `.btn{…gap:10px;min-height:52px;padding:12px 24px;font-size:17px;font-weight:700;color:#F0D9B5;background:#1A1512;border:3px solid #1A1512;box-shadow:5px 5px 0 #B58863}` `.btn:hover{transform:translate(-2px,-2px);box-shadow:7px 7px 0 #B58863}` `.btn.s{color:#1A1512;background:#FFFDF7;box-shadow:5px 5px 0 #1A1512}` `.btn.s:hover{background:#F0D9B5;box-shadow:7px 7px 0 #1A1512}` `.btn.sm{min-height:44px;padding:8px 16px;font-size:15px}`
  - `.card{background:#FFFDF7;border:3px solid #1A1512;box-shadow:6px 6px 0 #1A1512}`
  - `.chip{…gap:6px;padding:4px 10px;font-size:13px;font-weight:700;border:3px solid #1A1512}` tones `.c-ok{#1A1512 bg,#F0D9B5 text}` `.c-now{#B58863 bg,#1A1512}` `.c-lock{#F0D9B5 bg,#3B2416,dashed}` `.c-w{#FFFDF7,#1A1512}`
  - `.eyebrow{font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}`
  - Other values (title sizes, grids, max-widths such as 560/760/1280 px) come from each screen's own file.
- Content rule: decorative things (Inicio board, piece glyphs, icons, static wave) stay; anything stating a fact about the student or session comes from real data or is omitted. Never show "En curso", "vistas", "Continuar", Escuchando/Hablando/Pensando, or the mobile "Hablando" chip.
- Counts are computed (`modules.length`, `segments`, question total), never hard-coded.
- Texts: canvas Spanish copy, with English in `i18n/strings.ts`. Where the canvas has `{{ … }}` (call panels, exam result), keep current texts. Already-agreed call copy ("Volver a llamar", cut/time_limit/cooldown bodies) does not change.
- Icons: copy the canvas inline SVGs into `apps/web/src/ui/icons.tsx` (one component per icon, `aria-hidden="true"`, `currentColor`). No icon library.
- Breakpoint: `md` = 768px. Below it, mobile boards apply (Módulos, Lección); Inicio, Tour, Prueba stack their columns using ModulosMovil header/margins/type sizes.
- No `@apply`, no per-component CSS files. New tokens only if reused 3+ times; otherwise arbitrary values.
- Accessibility kept: real buttons/links, labels, existing `aria-live` regions, visible focus (`focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan`), 44px minimum targets.
- Every task ends green: `pnpm test`, `pnpm exec tsc -b`, `pnpm lint` (warnings OK, no errors), `pnpm build`, all from `apps/web`. Writes are UTF-8 (no Windows codepage); Spanish accents must survive.
- Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A long name (30+ chars) in "Hola, {nombre}" and long English module titles must wrap inside cards without overflowing or breaking the 3-column grid.
2. English (`lang=en`) copy is longer than Spanish; buttons and chips must not clip or overflow at 390px.
3. Wide screens (1440–1920px): content keeps the canvas max-widths and is centered; nothing stretches edge to edge except header and backgrounds.
4. Keyboard: every new button/link/toggle shows visible focus, and the language toggle stays disabled during a lesson.
5. A module list whose length is not 5 still renders the grid and computes "N de M" correctly.

---

### Task 1: Base components, icons, header and page background

**Files:**
- Create: `apps/web/src/ui/icons.tsx`
- Modify: `apps/web/src/ui/Button.tsx`, `ui/Card.tsx`, `ui/Chip.tsx`, `ui/Segmented.tsx`, `ui/Header.tsx`, `app/AppShell.tsx`, `src/index.css`, `i18n/strings.ts`
- Test: `apps/web/src/ui/ui.test.tsx`, `app/router.test.tsx` (adjust selectors)

**Canvas:** `Inicio.dc.html` (header, `.btn`, `.card`, `.chip`), `ModulosMovil.dc.html` (mobile header), `Main.dc.html` (component reference), `Modulos.dc.html` (segmented bar look).

**Interfaces:**
- Produces: `Button` variants `primary` (`.btn`) | `secondary` (`.btn.s`), sizes `md` | `sm` (`.btn.sm`), optional `icon` placed after the label; `Chip` tones `ok` | `now` | `lock` | `plain` with optional leading icon; `Card` (`.card`); `Segmented({ total, filled, current?, label })` styled as the canvas bar; `Header({ lang, onLang, langDisabled, onHelp })` with title from `t(lang,'appTitle')` = "Curso de ajedrez" / "Chess course"; icons `IconArrowRight, IconArrowLeft, IconCheck, IconLock, IconGlobe, IconHelp, IconClock, IconMic, IconMicOff, IconBoard, IconPhone, IconWave` (add any other icon a canvas file uses, named `Icon<Thing>`).
- Remove `danger` variant only if unused after updating its callers to the canvas look; remove dead `LinkButton` (unused).

- [ ] **Step 1: Write failing tests in `ui.test.tsx`:**
  - `Header` renders a button named "Español" (es) whose click calls `onLang('en')`; with `lang='en'` it shows "English" and calls `onLang('es')`.
  - `langDisabled` disables that button; `onHelp` undefined → no "Ayuda" button.
  - On every viewport the header buttons have an accessible name (icon-only on mobile still named via `aria-label` or visually hidden text).
  - Header shows "Curso de ajedrez".
  - `Chip tone="lock"` has a dashed border class; `Button variant="secondary"` does not use the tan shadow.
- [ ] **Step 2: Run** `pnpm test src/ui` → the new tests FAIL.
- [ ] **Step 3: Implement** icons, components and header from the canvas values. `AppShell` root gets `bg-[#F0D9B5] min-h-screen` (canvas `.root`) so no white page remains; screens provide their own inner padding. Replace the `<select>` with the toggle button. Update callers of removed variants. Update `index.css` only if a value is reused 3+ times.
- [ ] **Step 4: Run** all gates (Global Constraints) → green. Fix tests that relied on old selectors/text without weakening their intent.
- [ ] **Step 5: Commit** `feat(web): canvas header, base components and icons`.

### Task 2: Inicio (Welcome)

**Files:** Modify `apps/web/src/screens/Welcome.tsx`, `i18n/strings.ts`; Test `screens/screens.test.tsx`.

**Canvas:** `Inicio.dc.html` (two columns: chip "Curso para principiantes", h1 "Aprende ajedrez hablando con tu tutor", subtitle, label "¿Cómo te llamas?", input + "Comenzar →" inline; right column decorative board using `.bd`/`.pc` with the piece placement from the file).

**Interfaces:** Consumes `Button`, `Chip`, icons. Props unchanged: `Welcome({ lang, onStart })`.

- [ ] **Step 1: Update tests:** h1 is "Aprende ajedrez hablando con tu tutor"; input labelled "¿Cómo te llamas?" with placeholder "Tu nombre"; "Comenzar" disabled for spaces-only and calls `onStart('Ana')` for " Ana "; the board container has `aria-hidden="true"`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** from the canvas; below `md` the board goes under the form.
- [ ] **Step 4: Gates** → green.
- [ ] **Step 5: Commit** `feat(web): canvas welcome screen`.

### Task 3: Tour

**Files:** Modify `apps/web/src/tour/TourScreen.tsx`, `tour/MicTest.tsx`, `i18n/strings.ts`; Test `tour/TourScreen.test.tsx`.

**Canvas:** `Tour.dc.html` (step list 1–5, "Paso N de 5", card with title/body, mic meter with "Micrófono activo"/"Te escucho", Atrás / Siguiente →, "Saltar tour").

**Interfaces:** Behaviour of `TourScreen` and `MicTest` (meter via `levelMeter`, stream cleanup) unchanged.

- [ ] **Step 1: Update tests:** step list shows 5 named steps with the current one marked (`aria-current="step"`); "Paso 2 de 5" after one Siguiente; "Saltar tour" and finishing still call the existing completion handler; mic stream still stopped on unmount (keep existing test).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** from the canvas.
- [ ] **Step 4: Gates** → green.
- [ ] **Step 5: Commit** `feat(web): canvas tour screen`.

### Task 4: Módulos (desktop and mobile)

**Files:** Modify `apps/web/src/screens/ModuleMap.tsx`, `i18n/strings.ts`; Test `screens/screens.test.tsx`.

**Canvas:** `Modulos.dc.html` (eyebrow "TUS MÓDULOS", h1 "Hola, {nombre}", "Tu progreso" card with "N de M módulos completados" and segmented bar on the right, 3-column grid: completed / next / locked cards, exam as last cell) and `ModulosMovil.dc.html` (below `md`: "Hola" + name stacked, compact progress card "N de M módulos", single column cards without objectives).

**Interfaces:** Props unchanged: `ModuleMap({ lang, modules, progress, onOpen, onExam })`; needs `progress.name` for the greeting.

- [ ] **Step 1: Update tests:**
  - Heading "Hola, Ana"; progress text "2 de 5 módulos completados" computed from `modules.length`.
  - Completed card: chip "Completado" and button "Repasar"; next module: number badge, "3 lecciones", button "Empezar"; no text "En curso", "vistas" or "Continuar" anywhere (`queryByText(/En curso|vistas|Continuar/)` is null).
  - Locked cards: dashed group with chip "Bloqueado" and the existing unlock reason.
  - Exam cell: "Prueba final", question count text, locked chip "Bloqueada" until all completed; enabled button when all completed; saved `examResult` shown.
  - With 3 modules the progress reads "0 de 3 módulos completados".
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** from both boards. The question count: use a value the app already has; if none, add `examQuestionCount` to strings only if the backend count is fixed and documented in `apps/api` (check `apps/api/src/routes/exam.ts`); otherwise omit the count line.
- [ ] **Step 4: Gates** → green.
- [ ] **Step 5: Commit** `feat(web): canvas module map, desktop and mobile`.

### Task 5: Lección — shell, call layout, call-only and mobile

**Files:** Modify `apps/web/src/call/CallScreen.tsx`, `app/LessonRoute.tsx` (only if the bar needs data it does not pass yet), `i18n/strings.ts`; Test `call/CallScreen.test.tsx`.

**Canvas:** `Leccion.dc.html` (secondary bar: "← Módulos", "Módulo N · título", chip "Lección N de M", "Quedan mm:ss"; board with "Jugada N de M · SAN" left; right panel: Tutor avatar, avisos card "N/3 … por preguntas fuera del ajedrez", subtitles card "SUBTÍTULOS · TUTOR", buttons Silenciar / Ocultar tablero / Colgar), `LeccionSoloLlamada.dc.html` (board hidden: centered card, avatar, "Tutor", "En llamada · mm:ss" elapsed, static wave icon, subtitles, Silenciar / Mostrar tablero / Colgar — **no** Escuchando/Hablando/Pensando), `LeccionMovil.dc.html` (below `md`: compact bar "Módulo N / título / clock", board, subtitles, icon buttons + Colgar — **no** "Hablando" chip).

**Interfaces:** Consumes `useLiveCall` state as today (`state.board`, segment index, `secondsLeft`/deadline, strikes, captions, muted). Elapsed = `maxSessionSeconds − secondsLeft`. Module number = index of the module in `modules` + 1.

- [ ] **Step 1: Update tests:**
  - In call with a board: bar shows "Módulo 3 · Captura y jaque", "Lección 2 de 3" (from `onSegment(1)` and `segments=3`), "Quedan" + `formatClock`; board label "Jugada N de M · SAN".
  - Hide board → call-only card shows "En llamada · " + elapsed clock and a "Mostrar tablero" button; `queryByText(/Escuchando|Hablando|Pensando/)` is null.
  - Idle (before calling): "Lección" chip and clock absent; "Llamar al tutor" and "Volver" still work.
  - Existing tests for mute, hang up, strikes, captions with speaker label keep passing.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** from the three boards.
- [ ] **Step 4: Gates** → green.
- [ ] **Step 5: Commit** `feat(web): canvas lesson layout, call-only and mobile`.

### Task 6: Lección — connecting and panels

**Files:** Modify `apps/web/src/call/CallScreen.tsx` (connecting branch), `call/CallPanel.tsx`; Test `call/CallScreen.test.tsx`, `call/CallPanel.test.tsx`.

**Canvas:** `Leccion.dc.html` blocks "Conectando / Preparando tu llamada" (numbered steps `{{ p.n }} {{ p.label }}`, Cancelar) and the panel block (`{{ panel.chip }}`, title, text, note, button, "Volver a módulos").

**Interfaces:** Panel kinds, texts and actions unchanged (`CallPanel` props and `callAgain`/back actions); only layout and classes change.

- [ ] **Step 1: Update tests:** connecting shows eyebrow "Conectando", title "Preparando tu llamada", numbered steps with the current one marked, and "Cancelar" still calls hangUp then onExit; each panel kind renders its chip, title, body and "Volver a módulos"; the sr-only live step text stays.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** from the canvas blocks.
- [ ] **Step 4: Gates** → green.
- [ ] **Step 5: Commit** `feat(web): canvas connecting state and call panels`.

### Task 7: Prueba and resultado

**Files:** Modify `apps/web/src/screens/Exam.tsx`, `i18n/strings.ts`; Test `screens/Exam.test.tsx`.

**Canvas:** `Prueba.dc.html` (card max 760px: eyebrow "PRUEBA FINAL" + "Pregunta N de M" on one row, segmented bar, large question, options A–D with letter boxes, chosen option filled ink, checkbox "Leer preguntas en voz alta", "Siguiente →" bottom right) and `PruebaResultado.dc.html` (eyebrow, chip, title, big "N %", "N de M correctas", "Tus respuestas" grid numbered from `results[]` — dark = correct, dotted = incorrect — note "… Para aprobar necesitas 70 %", Reintentar / Volver a módulos).

**Interfaces:** Exam behaviour (fetch, speak greeting first, grading, retry, load/grade errors) unchanged. The 70 % in the note comes from where the app already knows the pass mark; if it only lives in the API, keep the canvas text as a string constant matching `apps/api` and say so in the report.

- [ ] **Step 1: Update tests:** "Pregunta 1 de 10" above the question; chosen option has `aria-pressed="true"` (or checked radio) and filled style; "Leer preguntas en voz alta" checkbox controls speech (inverse of the old "Silenciar voz" — reading on by default unless the old default differs; keep the old default behaviour); result shows "80 %", "8 de 10 correctas", a grid of 10 items each labelled correct/incorrect from `results[]`; Reintentar and Volver a módulos work; error states still render.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** from both boards.
- [ ] **Step 4: Gates** → green.
- [ ] **Step 5: Commit** `feat(web): canvas exam and result`.

### Task 8: Responsive and finish pass

**Files:** Any screen above for fixes; `apps/web/README.md` (one line: canvas reference location).

- [ ] **Step 1:** At 390px and 1440px, check each route for overflow and the Review Focus items (long name, `lang=en`, wide screen, focus, 3 modules). Add a test for any bug found.
- [ ] **Step 2: Gates** → green.
- [ ] **Step 3: Commit** `fix(web): canvas responsive pass` (skip if nothing changed).

### Visual check (controller, after each task's review)

The controller opens the app route and the matching canvas board in Claude in Chrome at the same width (1280, and 390 for boards with a mobile version), compares, and sends visible differences back to the implementer as a fix round before marking the task complete.
