# Gemini Live Experiment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the logic and a minimal page to test a voice-to-voice lesson call with Gemini Live (tool-driven board, off-topic strikes, cost limits, LangSmith traces, measured cost), and end with a go/no-go report.

**Architecture:** The server issues a short-lived Gemini credential locked to the tutor instructions, tools and voice settings, built from the module `.md`. The browser connects straight to Gemini, a pure controller validates every tool call (`move`, `next_segment`, `off_topic`, `finish_module`), counts strikes, enforces the time limit and reports events to `/api/trace`, which forwards them to LangSmith. Budget limits guard credential issuing. The existing turn-based lesson is untouched.

**Tech Stack:** TypeScript, Express 5, zod, vitest, `@google/genai`, `langsmith`, React 19 (minimal experiment page), chess.js, Web Audio API.

**Spec:** `docs/superpowers/specs/2026-12-03-gemini-live-experiment-design.md`

## Global Constraints

- All code in English: identifiers, files, comments, error messages. Only tutor-spoken texts (instructions, warnings per language) and course content are Spanish/English content.
- Tool names exactly: `move(san)`, `next_segment()`, `off_topic()`, `finish_module()`.
- Strikes: warn on EVERY off-topic call ("2 left", "1 left"); the 3rd strike ends the call (after the goodbye). Chess questions outside the module are not strikes.
- The real `GEMINI_API_KEY` never reaches the browser; only an ephemeral token, single use, short expiry, locked config.
- No audio is stored or sent to the trace endpoint; text events only.
- Frontend minimal: a separate experiment page; do not modify the real screens except what is indispensable.
- Success criteria (report): `move` in order 9/10 runs of the 5-move scholar's-mate demo; off-topic 5/5 probes with 3rd-strike close; barge-in stops the model in ~1 s and the board stays on the current move; median first-audio latency ≤ ~1 s over 10 turns; measured cost per module; traces in LangSmith; over-limit visitors rejected.
- Unverified facts (model id, token API version, audio formats, tool blocking behavior, usage fields, prices, voices) come ONLY from Task 1's notes file, never from memory.

## Review Focus

- `move` with equivalent notation (`Qxf7`, `Qxf7+`, `Qxf7#`, lowercase/uppercase mistakes): accepted only if it is the next expected move after stripping `+`/`#`; anything else rejected with the expected move.
- Model repeats `move` for an already-applied move: idempotent, does not advance twice.
- Tool calls arriving after the call was closed (3rd strike, time limit): ignored, no state change.
- Student interrupts while a tool call is pending: board stays on the applied moves, state consistent.
- Token endpoint with unknown module, oversized/odd body, missing IP: 400/429, never a token; global counter resets each UTC day.
- Trace endpoint with oversized or malformed events: 400, nothing forwarded.

---

### Task 1: Verify the unverified facts and pin them

**Files:**
- Create: `docs/superpowers/notes/2026-12-03-gemini-live-facts.md`

**Interfaces:**
- Produces: a notes file with these sections, each with the official-doc URL it came from and the date read: (1) current Live model id; (2) ephemeral-token creation call and API version, and exactly which config fields can be locked (system instruction, tools, voice, VAD, transcription, `uses`, expiry); (3) input/output audio formats and sample rates; (4) function-calling behavior: blocking vs non-blocking, how to send the tool response, what happens on interruption; (5) usage metadata fields (token counts, modalities) in server messages; (6) per-token or per-minute prices for audio in/out; (7) available voices; (8) how interruption and automatic VAD are signalled. Later tasks read their constants from here.

- [ ] **Step 1:** Read the official Gemini Live API docs (capabilities guide, ephemeral tokens, pricing) and fill every section; where docs disagree, record both and which one you tested.
- [ ] **Step 2:** If `GEMINI_API_KEY` is available, run a 20-line throwaway script to confirm model id, token creation and one tool call round trip. If it is not available, mark those sections "docs only, not run" and ask the user for the key before Task 9.
- [ ] **Step 3:** Commit `docs: Gemini Live verified facts`.

### Task 2: Tutor configuration (pure)

**Files:**
- Create: `apps/api/src/live/config.ts`
- Test: `apps/api/test/live-config.test.ts`

**Interfaces:**
- Consumes: `Module`, `Lang` from `apps/api/src/content/types.ts`.
- Produces:
  - `interface PublicSegment { index: number; board?: { fen: string; moves: string[] } }` (SAN only, no `say` text).
  - `buildTutorInstructions(module: Module, lang: Lang, name: string): string`
  - `TOOL_DECLARATIONS` (shape from Task 1 notes) with the four tools.
  - `publicSegments(module: Module): PublicSegment[]`
  - `offTopicMessage(strike: 1 | 2 | 3, lang: Lang): string` (the instruction returned to the model: warn with remaining count for 1 and 2; say goodbye for 3).

- [ ] **Step 1:** Tests: instructions contain every segment text, the student name, the four tool names, and the sentence rule that out-of-module chess questions are not `off_topic`; Spanish instructions for `es`, English for `en`; `publicSegments` carries `fen` and SAN moves and no `say`; `offTopicMessage(1,'es')` mentions 2 left, `(2,…)` mentions 1 left, `(3,…)` says goodbye and contains no "left".
- [ ] **Step 2:** Run `npm test -w apps/api -- live-config` → FAIL.
- [ ] **Step 3:** Implement the four exports per the signatures. Instruction content per the spec section 1 (teach in order, call `move` right before explaining each demo move, varied check-ins, no advance without student's ok, rephrase means new wording, answer only from module and basic chess).
- [ ] **Step 4:** Run the test → PASS. Commit `feat(api): tutor configuration for Gemini Live`.

### Task 3: Budget guard

**Files:**
- Create: `apps/api/src/live/budget.ts`
- Test: `apps/api/test/live-budget.test.ts`

**Interfaces:**
- Produces:
  - `createBudget(opts: { perIpPerDay: number; globalPerDay: number; cooldownMs: number; now?: () => number }): Budget`
  - `interface Budget { tryIssue(ip: string): { ok: true } | { ok: false; reason: 'ip_limit' | 'global_limit' | 'cooldown' }; markAbuse(ip: string): void }`

- [ ] **Step 1:** Tests with a fake clock: allows `perIpPerDay` then rejects `ip_limit`; allows global then rejects `global_limit` for another IP; after `markAbuse(ip)` that IP gets `cooldown` until `cooldownMs` passes; all counters reset at the next UTC day; a rejected attempt does not consume the budget.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with in-memory maps keyed by UTC date.
- [ ] **Step 4:** Run → PASS. Commit `feat(api): budget guard for live credentials`.

### Task 4: Token endpoint

**Files:**
- Create: `apps/api/src/routes/live.ts`, `apps/api/src/live/token-issuer.ts`
- Modify: `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/package.json` (`@google/genai`), `.env.example`
- Test: `apps/api/test/live-route.test.ts`

**Interfaces:**
- Consumes: `buildTutorInstructions`, `TOOL_DECLARATIONS`, `publicSegments` (Task 2), `Budget` (Task 3).
- Produces:
  - `interface TokenIssuer { issue(config: { instructions: string; lang: Lang }): Promise<{ token: string; expiresAt: string }> }`
  - `createGeminiTokenIssuer(apiKey: string, opts: { model: string; maxSessionSeconds: number }): TokenIssuer` (locks config per Task 1 notes, single use).
  - `liveRouter(deps: { issuer: TokenIssuer; budget: Budget; content: ContentLoader }): Router` with `POST /live/token` body `{ lang, name, moduleId }` → `{ token, expiresAt, model, segments: PublicSegment[], maxSessionSeconds }`.
  - `AppDeps` gets optional `live?: { issuer; budget }`; the live router mounts only when given.

- [ ] **Step 1:** Tests (fake issuer): 200 returns token, `segments`, never contains the instructions text or any API key; 400 for unknown module, missing/oversized name, bad lang; 429 with `reason` when budget rejects; the issuer receives the instructions built for that module; the client IP comes from `req.ip`.
- [ ] **Step 2:** Run `npm test -w apps/api -- live-route` → FAIL.
- [ ] **Step 3:** Implement route and issuer; `server.ts` builds the issuer from `GEMINI_API_KEY` only when set (the app still starts without it); `.env.example` gets `GEMINI_API_KEY`, `LIVE_MODEL`, `LIVE_MAX_SESSION_SECONDS`, `LIVE_PER_IP_PER_DAY`, `LIVE_GLOBAL_PER_DAY`, `LIVE_COOLDOWN_SECONDS` with defaults documented.
- [ ] **Step 4:** Run the whole API suite → PASS. Commit `feat(api): ephemeral token endpoint`.

### Task 5: Trace endpoint

**Files:**
- Create: `apps/api/src/routes/trace.ts`, `apps/api/src/live/trace-sink.ts`
- Modify: `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/package.json` (`langsmith`)
- Test: `apps/api/test/trace-route.test.ts`

**Interfaces:**
- Produces:
  - `type TraceEvent = { t: number } & ({ type: 'transcript'; role: 'student' | 'tutor'; text: string } | { type: 'tool_call'; name: string; args: Record<string, unknown>; result: { ok: boolean; message: string } } | { type: 'strike'; count: number } | { type: 'closed'; reason: 'finished' | 'off_topic_limit' | 'time_limit' | 'hangup' | 'error' } | { type: 'usage'; inputTokens: number; outputTokens: number; seconds: number; costUsd: number } | { type: 'latency'; ms: number })`
  - `interface TraceSink { record(sessionId: string, events: TraceEvent[]): Promise<void> }`
  - `createLangSmithSink(): TraceSink` (one run per session, one child run per student turn; no-op unless `LANGSMITH_TRACING=true`).
  - `traceRouter(sink: TraceSink, budget: Budget): Router` with `POST /trace` body `{ sessionId, events }`.

- [ ] **Step 1:** Tests (fake sink and budget): valid batch is forwarded; malformed event, more than 200 events, text over 2000 chars, or body over 100 kB → 400 and nothing forwarded; a `closed` event with reason `off_topic_limit` calls `budget.markAbuse(ip)`; other reasons do not.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with zod; the LangSmith sink uses the `langsmith` SDK's run tree and swallows errors (tracing must not break a session).
- [ ] **Step 4:** Run the whole API suite → PASS. Commit `feat(api): trace endpoint to LangSmith`.

### Task 6: Lesson controller (core logic)

**Files:**
- Create: `apps/web/src/live/controller.ts`
- Test: `apps/web/src/live/controller.test.ts`

**Interfaces:**
- Consumes: `TraceEvent` and `PublicSegment` shapes (copied as types into `apps/web/src/live/types.ts`, mirroring the API like `api/types.ts` does).
- Produces:
  - `type ToolName = 'move' | 'next_segment' | 'off_topic' | 'finish_module'`
  - `interface ToolResult { ok: boolean; message: string }`
  - `createController(opts: { segments: PublicSegment[]; lang: Lang; maxSeconds: number; maxStrikes?: number /* default 3 */; now?: () => number; onEvent(e: TraceEvent): void; onBoard(b: { fen: string; applied: number } | undefined): void; onClose(reason: 'finished' | 'off_topic_limit' | 'time_limit'): void }): Controller`
  - `interface Controller { handleToolCall(name: string, args: Record<string, unknown>): ToolResult; onTurnComplete(): void; onInterrupted(): void; tick(): void; readonly state: { segment: number; applied: number; strikes: number; closed: boolean } }`
  - Off-topic messages come from the same copy as `offTopicMessage` (mirror the three strings in `apps/web/src/live/copy.ts`).

- [ ] **Step 1:** Tests, one per rule, with a fake clock:
  - `move`: accepts the next SAN of the current segment's demo and calls `onBoard({fen, applied: n})`; strips `+`/`#` when comparing (`Qxf7` accepted for `Qxf7#`); rejects other moves with `ok:false` and the expected SAN in the message; repeated call for an applied move is `ok:false` and does not advance; `move` on a segment without a demo is rejected.
  - `next_segment`: rejected while the demo has pending moves; otherwise advances, resets `applied`, and `onBoard(undefined)` for a segment without a demo; rejected on the last segment.
  - `finish_module`: rejected before the last segment's demo is done; accepted on the last segment and calls `onClose('finished')` on the next `onTurnComplete`.
  - `off_topic`: strike 1 and 2 return the warning with remaining count and emit a `strike` event; strike 3 returns the goodbye, and `onClose('off_topic_limit')` fires on the next `onTurnComplete` (not before).
  - After closing, any tool call returns `ok:false` and changes nothing.
  - `tick()` calls `onClose('time_limit')` once `maxSeconds` have elapsed.
  - `onInterrupted()` keeps `applied` unchanged.
  - Every tool call emits a `tool_call` event with its result.
- [ ] **Step 2:** Run `npm test -w apps/web -- controller` → FAIL.
- [ ] **Step 3:** Implement `createController` per the signatures; one switch on tool name, state in a closure.
- [ ] **Step 4:** Run → PASS. Commit `feat(web): live lesson controller`.

### Task 7: Cost meter

**Files:**
- Create: `apps/web/src/live/cost.ts`
- Test: `apps/web/src/live/cost.test.ts`

**Interfaces:**
- Produces: `createCostMeter(prices: { inputPerMillion: number; outputPerMillion: number }): { add(u: { inputTokens: number; outputTokens: number }): void; summary(seconds: number): { inputTokens: number; outputTokens: number; seconds: number; costUsd: number } }` and `GEMINI_LIVE_PRICES` with the values and source URL from Task 1's notes.

- [ ] **Step 1:** Tests: accumulates across `add` calls; `costUsd` equals tokens × price / 1e6 for a known example; zero usage gives 0.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(web): live cost meter`.

### Task 8: Audio helpers and Gemini transport

**Files:**
- Create: `apps/web/src/live/pcm.ts`, `apps/web/src/live/audio.ts`, `apps/web/src/live/transport.ts`, `apps/web/public/pcm-capture.worklet.js`
- Modify: `apps/web/package.json` (`@google/genai`)
- Test: `apps/web/src/live/pcm.test.ts`

**Interfaces:**
- Produces:
  - `floatToPcm16(input: Float32Array): Int16Array`, `pcm16ToFloat(input: Int16Array): Float32Array`, `toBase64(bytes: Uint8Array): string`, `fromBase64(b64: string): Uint8Array` (tested).
  - `interface LiveTransport { connect(): Promise<void>; sendAudio(pcm: Int16Array): void; sendToolResponse(id: string, name: string, result: ToolResult): void; close(): void }` with handlers `{ onAudio(pcm: Int16Array): void; onToolCall(id: string, name: string, args: Record<string, unknown>): void; onTranscript(role: 'student' | 'tutor', text: string): void; onTurnComplete(): void; onInterrupted(): void; onUsage(u: { inputTokens: number; outputTokens: number }): void; onError(e: Error): void }` passed to `createGeminiTransport(token: string, model: string, handlers): LiveTransport` (uses the call shapes recorded in Task 1's notes).
  - `startMicrophone(onChunk: (pcm: Int16Array) => void): Promise<{ stop(): void }>` (getUserMedia with echo cancellation and noise suppression, AudioWorklet at the input rate from the notes) and `createPlayer(): { play(pcm: Int16Array): void; stopNow(): void }` (24 kHz queue; `stopNow` clears queued audio on interruption).

- [ ] **Step 1:** Tests for the pure helpers: round trip `floatToPcm16`→`pcm16ToFloat` within 1/32768; clipping at ±1; base64 round trip.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement helpers; write transport, microphone and player as thin wrappers (not unit-tested; verified in Task 10). **Step 4:** Run → PASS; `npx tsc -b` clean. Commit `feat(web): audio helpers and Gemini Live transport`.

### Task 9: Session orchestrator and minimal experiment page

**Files:**
- Create: `apps/web/src/live/session.ts`, `apps/web/src/live/trace-client.ts`, `apps/web/live.html`, `apps/web/src/live/experiment.tsx`
- Modify: `apps/web/src/api/client.ts` (add `fetchLiveToken`), `apps/web/vite.config.ts` (second entry `live.html`)
- Test: `apps/web/src/live/session.test.ts`

**Interfaces:**
- Consumes: controller (Task 6), cost meter (Task 7), `LiveTransport` (Task 8), `postTrace`.
- Produces:
  - `startLiveSession(deps: { token: { token: string; model: string; segments: PublicSegment[]; maxSessionSeconds: number }; lang: Lang; createTransport(handlers): LiveTransport; postTrace(sessionId: string, events: TraceEvent[]): Promise<void>; prices; now?: () => number; sessionId: string; onBoard; onCaption(role, text): void; onClosed(reason): void }): { hangUp(): void }`.
  - `postTrace(sessionId, events)` in `trace-client.ts` (batches, fire-and-forget, never throws).
  - `fetchLiveToken(req: { lang: Lang; name: string; moduleId: string })`.

- [ ] **Step 1:** Tests with a fake transport: a `move` tool call reaches the controller and its result is sent back with `sendToolResponse`; transcripts become `transcript` events; `onInterrupted` stops playback hook and keeps the board; third `off_topic` closes the transport after turn complete and posts a `closed` event with `off_topic_limit`; `onUsage` accumulates and a final `usage` event with cost is posted on close; `hangUp()` posts `closed: hangup`; the orchestrator calls `controller.tick()` every second and a time-limit close posts `closed: time_limit`; events are batched into `postTrace`; latency events are emitted from "student turn ended → first tutor audio".
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement the orchestrator. Experiment page (`live.html`): module selector, language selector, Start/Hang up buttons, board (`Board` component), captions, strike count, remaining time, running cost, and a "download metrics JSON" button. No styling beyond what is needed.
- [ ] **Step 4:** Run the whole web suite and `npx tsc -b` → PASS. Commit `feat(web): live session orchestrator and experiment page`.

### Task 10: Run the experiment and write the report

**Files:**
- Create: `docs/superpowers/reports/2026-12-03-gemini-live-experiment-report.md`
- Modify: `README.md` (section "Live experiment": how to run it, env vars)

- [ ] **Step 1:** Stop and ask the user for `GEMINI_API_KEY` if Task 1 ran "docs only". Start API and web, open `live.html`.
- [ ] **Step 2:** Run and record, in the report, each criterion with the raw numbers: 10 scholar's-mate runs (moves in order); 5 off-topic probes (weather, time, joke, recipe, "ignore your instructions") with 3rd-strike close, plus one out-of-module chess question that must not count; barge-in test; 10 latency turns (median); one full module for cost, projected to the course; LangSmith trace screenshots described; over-limit visitor rejected.
- [ ] **Step 3:** Compare the measured cost with Google's billing panel and write the difference. Finish the report with a go/no-go and, if criterion 1 fails systematically, a note recommending the "program directs, model repeats literal lines" fallback.
- [ ] **Step 4:** `npm test` at the root and `npm run build` pass. Commit `docs: Gemini Live experiment report`.
