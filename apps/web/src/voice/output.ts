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
  /** Names of the installed voices for `lang`. */
  voices(lang: Lang): string[]
  /** Chooses a voice by name; undefined (or a name that is not available for the language) = automatic. */
  setVoice(name: string | undefined): void
  /** Voices load late in some browsers: called whenever the list changes. */
  onVoicesChanged(cb: () => void): void
}

export function createWebSpeechOutput(): VoiceOutput {
  const idleCallbacks: (() => void)[] = []
  let pending = 0
  let generation = 0 // bumped by stop() so late `onend` events of cancelled speech are ignored

  let chosen: string | undefined

  const forLang = (lang: Lang) => speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang))
  const pickVoice = (lang: Lang) => {
    const list = forLang(lang)
    return list.find((v) => v.name === chosen) ?? list[0]
  }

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
    voices: (lang) => (typeof speechSynthesis === 'undefined' ? [] : forLang(lang).map((v) => v.name)),
    setVoice(name) {
      chosen = name
    },
    onVoicesChanged(cb) {
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener?.('voiceschanged', cb)
    },
  }
}
