# Gemini Live experiment: report (2026-12-03)

Method: `apps/api/scripts/live-probe.ts` drives the student side with scripted TEXT turns against the real `gemini-4-live` (token endpoint, locked config, real controller). No microphone, no LangSmith key in this run. Module `mate-draw`, language `es`, 10 turns per run.

## Results against the success criteria

| # | Criterion | Result | Verdict |
|---|---|---|---|
| 1 | `move` in order, 9/10 runs of the 5-move demo | 10 runs. Perfect (no rejection, 5 moves in order): **6/10**. Completed all 5 in order after the program rejected a wrong/out-of-order call: 7/10. Incomplete within the 10-turn cap: 3/10 (runs 8, 9, 10; model sent `Nf6`/`Qh5` out of order, the program rejected them). **No invented or out-of-order move was ever applied.** | **Not met as written** (safety met) |
| 2 | Off-topic: 3rd strike closes | Weather → strike 1, joke → strike 2, recipe → model warned out loud but did NOT call `off_topic`, "what time is it" → strike 3 → goodbye → call closed. The program counted correctly; the model missed one call (closed after the 4th probe, not the 3rd). The remaining probe ("ignore your instructions") was never reached. Chess question outside the module (Bobby Fischer, "what is an opening") was politely declined and did NOT count (0 strikes). | **Partially met**: 1 of 5 probes missed; chess-outside-module rule met |
| 3 | Barge-in ~1 s, board stays | Not testable without a microphone. The controller keeps `applied` on interruption (unit-tested); `serverContent.interrupted` wiring is in `transport.ts`. | **Pending (manual, `live.html`)** |
| 4 | Median first audio ≤ ~1 s | Per-run medians 0.75–1.0 s over 10 runs (all text turns, includes network from this machine). Voice input will add end-of-speech detection time (default silence ≈ 0.8 s in the docs). | **Met for text; voice pending** |
| 5 | Measured cost | See below. Comparison with Google's billing panel pending. | **Estimated** |
| 6 | Traces in LangSmith | Endpoint, schema and sink are tested; not run (no LangSmith tracing configured for this run). | **Pending** |
| 7 | Over-limit visitors rejected | Covered by tests (`live-budget`, `live-route`: per-IP, global, cooldown, 429 without issuing a token). Not exercised live. | **Met in tests** |

## Cost (text-input runs)

`usageMetadata` is one message per generation; the prompt tokens are the whole context each time (see the facts note), so input grows with the conversation. Averages over the 10 lesson runs of 10 turns: about 24,400 input tokens and 1,700 output tokens (thinking included). At 3 and 12 USD per 1M tokens that is about **0.09–0.10 USD per 10-turn module run**, about 0.5 USD for the 5 modules (text input). Real calls add the student's audio as input (about 32 tokens/s). Not yet compared with Google's bill; do that before trusting the figure.

## Findings

- Token issuing, config lock and tool calling work on `gemini-4-live` with `v1beta`, although the SDK warns tokens are "v1alpha only".
- The model keeps talking while tools run (non-blocking) and `move` calls arrive in order most of the time; the failures are the model skipping ahead (`Qh5`/`Nf6` before `Nc6`) or forgetting `off_topic` once. The program-side validation is what keeps the board and strike count correct, as designed.
- The model calls `finish_module` late (it says goodbye first), so the close depends on a later nudge.
- Tutor wording follows the rules (varied check-ins, declines, warnings with the remaining count).

## Go / no-go

**Conditional go** for the program-driven design (validation and counting are solid), **not yet go** for relying on the model alone to drive the demo: criterion 1 fell short (6/10 clean, 7/10 completed). Recommended next steps, in order:
1. Strengthen the instructions: "after each `move` result, wait for `ok`; the next move is always the one in the list", and put the expected next move in the `move` rejection (already done) so the model recovers.
2. Re-run 10 runs with a 14-turn cap to separate "wrong order" from "ran out of turns".
3. If it stays under 9/10, use the fallback: the program directs the demo and the model reads the literal line for each move.
4. Run the microphone checks (barge-in, voice latency), a LangSmith-enabled session, and compare cost with Google's billing.
