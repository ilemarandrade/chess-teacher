import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from '@google/genai'
import { INPUT_RATE } from './audio'
import { fromBase64, toBase64 } from './pcm'
import type { ToolResult } from './types'

export interface TransportHandlers {
  onAudio(pcm: Int16Array): void
  onToolCall(id: string, name: string, args: Record<string, unknown>): void
  onTranscript(role: 'student' | 'tutor', text: string): void
  onTurnComplete(): void
  onInterrupted(): void
  onUsage(u: { inputTokens: number; outputTokens: number }): void
  onError(e: Error): void
}

export interface LiveTransport {
  connect(): Promise<void>
  sendAudio(pcm: Int16Array): void
  sendToolResponse(id: string, name: string, result: ToolResult): void
  close(): void
}

/**
 * Thin wrapper over the Gemini Live SDK, connecting with the server-issued ephemeral token
 * (the config is locked in the token, so nothing but the model is chosen here).
 * Call shapes: docs/superpowers/notes/2026-12-03-gemini-live-facts.md.
 */
export function createGeminiTransport(
  token: string,
  model: string,
  apiVersion: string,
  handlers: TransportHandlers,
): LiveTransport {
  let session: Session | undefined
  // The API reports cumulative counts per message; the meter wants the increment.
  let lastIn = 0
  let lastOut = 0

  function onMessage(m: LiveServerMessage) {
    const content = m.serverContent
    for (const part of content?.modelTurn?.parts ?? []) {
      if (part.inlineData?.data) {
        const bytes = fromBase64(part.inlineData.data)
        handlers.onAudio(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2))
      }
    }
    if (content?.inputTranscription?.text) handlers.onTranscript('student', content.inputTranscription.text)
    if (content?.outputTranscription?.text) handlers.onTranscript('tutor', content.outputTranscription.text)
    if (content?.interrupted) handlers.onInterrupted()
    for (const call of m.toolCall?.functionCalls ?? []) {
      handlers.onToolCall(call.id ?? '', call.name ?? '', (call.args ?? {}) as Record<string, unknown>)
    }
    if (m.usageMetadata) {
      const input = m.usageMetadata.promptTokenCount ?? 0
      const output = m.usageMetadata.responseTokenCount ?? 0
      handlers.onUsage({ inputTokens: Math.max(0, input - lastIn), outputTokens: Math.max(0, output - lastOut) })
      lastIn = Math.max(lastIn, input)
      lastOut = Math.max(lastOut, output)
    }
    if (content?.turnComplete) handlers.onTurnComplete()
  }

  return {
    async connect() {
      const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion } })
      session = await ai.live.connect({
        model,
        config: { responseModalities: [Modality.AUDIO] }, // everything else is locked in the token
        callbacks: {
          onmessage: onMessage,
          onerror: (e) => handlers.onError(new Error(e.message || 'connection error')),
          onclose: () => undefined,
        },
      })
    },
    sendAudio(pcm) {
      session?.sendRealtimeInput({
        audio: { data: toBase64(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)), mimeType: `audio/pcm;rate=${INPUT_RATE}` },
      })
    },
    sendToolResponse(id, name, result) {
      session?.sendToolResponse({ functionResponses: [{ id, name, response: { ...result } }] })
    },
    close() {
      session?.close()
      session = undefined
    },
  }
}
