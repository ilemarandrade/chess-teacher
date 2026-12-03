import type { Lang } from '../api/types'

export interface VoiceInput {
  isSupported(): boolean
  /** Listens once. Resolves with the transcript, or '' on silence/timeout/error. Never rejects. */
  listen(lang: Lang, opts: { timeoutMs: number }): Promise<string>
  /** Stops the recognition in progress, if any (its listen() resolves with what was heard). */
  cancel(): void
}

// Minimal typing for the (still prefixed in some browsers) SpeechRecognition API.
interface Recognition {
  lang: string
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start(): void
  stop(): void
}
type RecognitionCtor = new () => Recognition

const ctor = () =>
  (globalThis as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor })
    .SpeechRecognition ??
  (globalThis as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition

export function createWebSpeechInput(): VoiceInput {
  // Chrome allows one active recognition: a new listen() stops the previous one.
  let active: Recognition | null = null
  return {
    cancel: () => active?.stop(),
    isSupported: () => ctor() !== undefined,
    listen(lang, { timeoutMs }) {
      const Ctor = ctor()
      if (!Ctor) return Promise.resolve('')
      return new Promise<string>((resolve) => {
        active?.stop()
        const rec = new Ctor()
        active = rec
        rec.lang = lang === 'es' ? 'es-ES' : 'en-US'
        let transcript = ''
        const timer = setTimeout(() => rec.stop(), timeoutMs) // silence → stop → onend resolves ''
        const finish = () => {
          clearTimeout(timer)
          if (active === rec) active = null
          resolve(transcript.trim())
        }
        rec.onresult = (e) => {
          transcript = e.results[0]?.[0]?.transcript ?? ''
        }
        rec.onend = finish
        rec.onerror = finish
        try {
          rec.start()
        } catch {
          finish()
        }
      })
    },
  }
}
