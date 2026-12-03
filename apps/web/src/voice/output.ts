import type { Lang } from '../api/types'

// The agent only produces TEXT. Turning text into sound is hidden behind this
// interface, so Web Speech can later be replaced by a neural TTS (e.g. Chatterbox)
// by writing another adapter, without touching the agent or the API.
export interface VoiceOutput {
  speak(text: string, lang: Lang): void
  stop(): void
  /** Called every time the speech queue becomes empty (not after stop()). */
  onIdle(cb: () => void): void
  isSupported(): boolean
}

export function createWebSpeechOutput(): VoiceOutput {
  const idleCallbacks: (() => void)[] = []
  let pending = 0
  let generation = 0 // bumped by stop() so late `onend` events of cancelled speech are ignored

  const pickVoice = (lang: Lang) => speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang))

  return {
    isSupported: () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined',
    speak(text, lang) {
      const utterance = new SpeechSynthesisUtterance(text)
      const voice = pickVoice(lang) // voices may load late; if none yet the browser default is used
      if (voice) utterance.voice = voice
      utterance.lang = voice?.lang ?? (lang === 'es' ? 'es-ES' : 'en-US')
      const mine = generation
      pending++
      // A failed utterance (no voice for the language, autoplay blocked…) must also count as
      // finished, otherwise the lesson would wait for the end of the speech forever.
      const finished = () => {
        if (mine !== generation) return
        pending--
        if (pending === 0) idleCallbacks.forEach((cb) => cb())
      }
      utterance.onend = finished
      utterance.onerror = finished
      speechSynthesis.speak(utterance)
    },
    stop() {
      generation++
      pending = 0
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel() // browsers without TTS must not crash on stop
    },
    onIdle: (cb) => void idleCallbacks.push(cb),
  }
}
