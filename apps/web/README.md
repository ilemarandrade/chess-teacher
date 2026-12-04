# Chess Teacher - web

React 19 + Vite + TypeScript SPA. Tailwind v4 for styling, react-router for routes, vitest + Testing Library for tests, Oxlint for lint. The tutor talks to the student over a live voice call (Gemini Live); the API in `apps/api` mints the call token and grades the exam.

```
pnpm dev        # Vite dev server
pnpm test       # vitest run
pnpm exec tsc -b
pnpm lint
pnpm build
```

## Routes

Defined in `src/app/router.tsx` (`createBrowserRouter`). `AppShell` owns progress, language, modules and voice, renders the header, and passes them to screens through the outlet context.

| Route | What it does |
| --- | --- |
| `/` | Welcome: asks for the student's name and creates the progress. |
| `/tour` | Five-step intro with a local microphone level test. Marks `tourSeen`. Reachable again from the header Help button. |
| `/modulos` | Module map: progress bar, one card per module (locked until the previous one is done), exam card. |
| `/leccion/:moduleId` | The live voice call for a module (connecting steps, in-call board and captions, result panels). Locked modules redirect to `/modulos`. |
| `/prueba` | Multiple-choice exam read aloud, graded by the API. Only open once every module is complete. |
| `*` | Redirects to `/`. All routes except `/` redirect to `/` when there is no saved progress. |

### Deep links need a host fallback

`createBrowserRouter` uses real paths, so a production host must serve `index.html` for any path that is not a static file (for example `/modulos` opened directly). Vite dev and `vite preview` already do this. Production hosting is not chosen yet; whichever host is picked needs that rewrite.

## Styling: Tailwind v4

- Plugin: `@tailwindcss/vite` (see `vite.config.ts`). No `tailwind.config`, no `@apply`, no extra CSS files: utilities only.
- Tokens live in `@theme static` in `src/index.css`: `ink #1A1512`, `cream #F0D9B5`, `paper #FFFDF7`, `tan #B58863`, `brown #3B2416`, plus `shadow-card` / `shadow-btn` (hard, offset, no blur) and the `Space Grotesk` sans font.
- Look: 3px ink borders and hard shadows. Space Grotesk is loaded with a `<link>` in `index.html` (not bundled).
- All user-facing text goes through `t(lang, key)` (`src/i18n`); `es` and `en` keys must stay identical (a test checks it).

## Source layout

- `src/ui` - shared components: `Button` / `LinkButton`, `Card`, `Chip`, `Segmented` (progress cells), `Header`. They carry the focus-visible outline.
- `src/call` - the live call: `useLiveCall` (resources and lifecycle), `callState` (reducer), `CallScreen` (idle / connecting / in call), `CallPanel` (failure, limit and end results), helpers `formatClock` and `moveLabel`.
- `src/app` - router, `AppShell`, route guards, unlock rules, `LessonRoute`.
- `src/screens` - `Welcome`, `ModuleMap`, `Exam`. `src/tour` - `TourScreen`, `MicTest`, `levelMeter`.
- `src/board` - chess board (scales to its container, max 360px). `src/store` - progress in localStorage. `src/api` - API client and SSE.

### Kept but unrouted

`src/lesson/*` (old turn-based lesson), `src/voice/*` (Web Speech input/output, still used by the exam and shell), the old `src/tour/steps.ts` and `useTour.ts` (driver.js), and `live.html` + `src/live/experiment.tsx` (the live experiment page) stay on disk and compile, but no route renders the turn-based lesson. They no longer have styles of their own, so they may look unstyled.

## Deferred

- Resume at the saved segment ("En curso" state on the module map).
- Text mode (typing instead of speaking).
- Update the canvas/design copy for the call panels.

Canvas reference boards (the design source of truth for each screen) live in `docs/superpowers/specs/canvas/`.
