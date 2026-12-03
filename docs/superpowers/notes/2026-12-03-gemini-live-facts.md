# Gemini Live: verified facts (docs only, not run)

Read on 2026-12-03 from the official docs (`ai.google.dev/...` redirects to `aistudio.google.com/docs/...`).
Status: **docs only, not run with a real key** (no `GEMINI_API_KEY` yet). Pages were partly read verbatim and partly via model-extracted summaries; items marked ⚠ need confirmation in the first real run.

Sources:
- https://aistudio.google.com/docs/live-api/capabilities
- https://aistudio.google.com/docs/live-api/tools
- https://aistudio.google.com/docs/live-api/session-management
- https://aistudio.google.com/docs/live-api/ephemeral-tokens
- https://aistudio.google.com/api-reference/generate-content/create-token
- https://aistudio.google.com/docs/pricing and https://aistudio.google.com/docs/tokens

## 1. Model

- Audio-to-audio: `gemini-4-live`. Legacy still listed: `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`, `gemini-3.1-flash-live-preview`, `gemini-2.5-flash-native-audio-preview-12-2025`.
- The Live API is "in preview".

## 2. Ephemeral tokens

- Server (Node):
  ```ts
  const client = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } })
  const token = await client.authTokens.create({
    config: {
      uses: 1,
      expireTime, // ISO string, default 30 min, must be < 20 h
      newSessionExpireTime, // default 60 s: new sessions rejected after this
      liveConnectConstraints: { model: 'gemini-4-live', config: { ...locked fields } },
    },
  })
  // the token value is token.name
  ```
  The REST wire name for `liveConnectConstraints` is `bidiGenerateContentSetup` (use it if the SDK rejects the first). ⚠
- Browser: `new GoogleGenAI({ apiKey: token.name, httpOptions: { apiVersion: 'v1beta' } })`, then `ai.live.connect({ model, config, callbacks })`.
- Only works for the Live API and only with `v1beta`.
- Locking: with a setup in the token and no `fieldMask`, the effective setup is taken entirely from the token and the client's setup is ignored. With `fieldMask`, only the listed fields are taken from the token. Setup fields that exist: `model`, `generationConfig` (`responseModalities`, `speechConfig`), `systemInstruction`, `tools`, `realtimeInputConfig`, `sessionResumption`, `contextWindowCompression`, `inputAudioTranscription`, `outputAudioTranscription`, `proactivity`. The doc does NOT list which fields are non-lockable. ⚠ Verify that a client cannot override `systemInstruction` and `tools`.
- `uses: 1`: resuming a session does not count as a use. Reconnecting within `expireTime` needs `sessionResumption`.
- Billing/tier requirement for the Live API: **not found**. ⚠ (pricing page says the free tier is "Free of charge" for the Live models; confirm in the real run.)

## 3. Audio

- Input: raw little-endian 16-bit PCM, natively 16 kHz, `mimeType: 'audio/pcm;rate=16000'` (other rates are resampled).
- Output: raw 16-bit PCM at 24 kHz.

## 4. Function calling

- `gemini-4-live` default is `NON_BLOCKING` (the model keeps talking while the call runs). `BLOCKING` only in default/`MINIMAL` thinking mode; with thinking `LOW`/`MEDIUM`/`HIGH` only `NON_BLOCKING`, no scheduling.
- Declaration: `{ name, description, parameters, behavior }` with `behavior: Behavior.NON_BLOCKING | Behavior.BLOCKING`.
- Tool call arrives as `message.toolCall.functionCalls[]`, each with `id`, `name`, `args`.
- Reply: `session.sendToolResponse({ functionResponses: [{ id, name, response: { result: ... } }] })`. The API does not answer automatically.
- Scheduling goes inside `response`: `{ result, scheduling: FunctionResponseScheduling.INTERRUPT | WHEN_IDLE | SILENT }`. ⚠ one doc column says `INTERRUPTED`.
- On interruption the server discards pending calls and sends a `serverContent` message with the ids of the cancelled calls (field name not found). ⚠

## 5. Interruption and VAD

- Config: `realtimeInputConfig.automaticActivityDetection` with `disabled`, `startOfSpeechSensitivity`, `endOfSpeechSensitivity`, `prefixPaddingMs`, `silenceDurationMs`. Docs sample uses 100 ms silence, text recommends 500–800 ms (server default ≈ 800). ⚠
- Interruption signal: `serverContent.interrupted === true` → stop playback and clear queued audio.
- Manual VAD: `disabled: true` + `sendRealtimeInput({ activityStart: {} })` / `{ activityEnd: {} }`; `sendRealtimeInput({ audioStreamEnd: true })` when the stream pauses.

## 6. Transcription and turns

- Enable: `inputAudioTranscription: {}` and `outputAudioTranscription: {}`.
- Arrive at `serverContent.inputTranscription.text` and `serverContent.outputTranscription.text`.
- Turn end: `serverContent.turnComplete`; `serverContent.generationComplete` when generation ended. With thinking LOW+ `turnComplete` does not mean idle (`interaction_status`). ⚠

## 7. Usage metadata

- Server message `usageMetadata` with `totalTokenCount` and `responseTokensDetails[]` (`{ modality, tokenCount }`). **Input-side breakdown not documented.** ⚠ Consequence: the cost meter must also work from seconds of audio (see pricing).

## 8. Voices

- `speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }, languageCode }`. `gemini-4-live` has 2,000+ preset voices; list with `client.voices.list({ type_: ['prebuilt'] })`. Default voice `Zephyr` when only a language is set. `Kore` is documented.

## 9. Pricing (`gemini-4-live`, USD)

| | per 1M tokens | per minute of audio |
|---|---|---|
| Input audio | 3.00 | 0.005 |
| Output audio | 12.00 | 0.018 |
| Input text | 0.75 | — |
| Output text (incl. thinking) | 4.50 | — |

- Free tier: "Free of charge" (for input and output).
- Audio is ~32 tokens per second in the general tokens page (25/s for translate/transcribe models). ⚠ Live-specific rate not stated.
- Pricing page had no date; revisit before trusting the figures.

## 10. Limits

- Session length without compression: audio only 15 min; connection ≈ 10 min, `goAway.timeLeft` arrives before closing; resumption via `sessionResumption` handle (valid 2 h). Context window compression `contextWindowCompression: { slidingWindow: {} }` allows longer sessions. A module (~3 min) is well inside the limit.
- `thinkingLevel`: `MINIMAL | LOW | MEDIUM | HIGH`.

## Decisions for the plan that come from these notes

- Model: `gemini-4-live`, API version `v1beta`, voice `Kore` (changeable via env).
- Tools are declared `NON_BLOCKING` (the default) and the controller returns immediately; use `thinkingLevel: MINIMAL` so `BLOCKING` stays an option if the experiment shows ordering problems.
- Cost meter takes both tokens and audio seconds; primary estimate = seconds × per-minute price, tokens used when the server reports them.
- Prices constant: input audio 0.005 $/min, output audio 0.018 $/min.

## Findings from the installed SDK (`@google/genai` 3.7.0), 2026-12-03

- `ai.authTokens.create({ config: { uses, expireTime, newSessionExpireTime, liveConnectConstraints: { model, config }, lockAdditionalFields } })`; the token string is `token.name`.
- SDK doc comment: when `liveConnectConstraints` is set, **all** fields in the live config are locked and the client's own values are ignored (case 2). This answers the lockability question for the SDK; still ⚠ to confirm in the real run that the browser cannot override `systemInstruction` or `tools`.
- SDK doc comment says ephemeral tokens are "Support in v1alpha only", while the website says `v1beta`. The API version is therefore configurable (`LIVE_API_VERSION`, default `v1beta`) and returned to the browser by the token endpoint. ⚠ Confirm in the first real run.
- `ThinkingLevel.MINIMAL` exists; `Behavior.NON_BLOCKING` / `BLOCKING` exist.

## More findings from the SDK types (3.7.0)

- `usageMetadata` DOES carry input-side counts: `promptTokenCount`, `promptTokensDetails[]`, `responseTokenCount`, `responseTokensDetails[]`, `thoughtsTokenCount`, `totalTokenCount`. Whether they are cumulative or per message is ⚠ unverified; the transport reports increments assuming cumulative (never negative).
- Server message fields: `serverContent` (`modelTurn.parts[].inlineData`, `turnComplete`, `interrupted`, `inputTranscription`, `outputTranscription`), `toolCall.functionCalls[]`, `toolCallCancellation`, `goAway`.

## Verified against the real API (text-driven probe, 2026-12-03)

Run with `apps/api/scripts/live-probe.ts` (text turns, real controller, real `gemini-4-live`).

- Token issuing works: `authTokens.create` with `liveConnectConstraints` on `v1beta`, token name starts `auth_tokens/…`. Browser-style connect with the token and only `{ responseModalities: [AUDIO] }` still produced a tutor that followed the locked system instruction and called the declared tools → the config lock works for `systemInstruction` and `tools` (a client override was not attempted).
- Tools are called with the default non-blocking behavior and the tutor keeps talking while the response is sent; `move` calls arrived in order.
- `usageMetadata`: one message per generation; `promptTokenCount` is the WHOLE context for that generation (grows each turn: 905, 1582, 1633, 2081, 2361), `responseTokenCount` is only that response (536, 6, 385, 197, 114), `thoughtsTokenCount` separate. They are summed, not diffed (the earlier "cumulative" assumption was wrong). `promptTokensDetails` splits TEXT (instructions) and AUDIO (prior tutor audio replayed as input).
- Time to first audio after a text turn: 577–1250 ms (median ≈ 0.75 s), includes the network from this machine.
