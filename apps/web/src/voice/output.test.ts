import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWebSpeechOutput } from './output'

class FakeUtterance {
  voice: unknown
  lang = ''
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  text: string
  constructor(text: string) {
    this.text = text
  }
}

let spoken: FakeUtterance[]
const synth = {
  speak: vi.fn((u: FakeUtterance) => void spoken.push(u)),
  cancel: vi.fn(),
  getVoices: () => [
    { lang: 'en-US', name: 'Sam' },
    { lang: 'es-ES', name: 'Lucía' },
    { lang: 'es-MX', name: 'Paulina' },
  ],
  addEventListener: vi.fn(),
}

beforeEach(() => {
  spoken = []
  synth.speak.mockClear()
  synth.cancel.mockClear()
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
})
afterEach(() => vi.unstubAllGlobals())

describe('web speech output', () => {
  it('speaks with a voice matching the language', () => {
    createWebSpeechOutput().speak('Hola', 'es')
    expect((spoken[0].voice as { lang: string }).lang).toBe('es-ES')
  })

  it('lists only the voices of the language', () => {
    const out = createWebSpeechOutput()
    expect(out.voices('es')).toEqual(['Lucía', 'Paulina'])
    expect(out.voices('en')).toEqual(['Sam'])
  })

  it('speaks with the chosen voice, and falls back to automatic if it is gone or from another language', () => {
    const out = createWebSpeechOutput()
    out.setVoice('Paulina')
    out.speak('Hola', 'es')
    expect((spoken[0].voice as { name: string }).name).toBe('Paulina')
    out.setVoice('Desaparecida')
    out.speak('Hola', 'es')
    expect((spoken[1].voice as { name: string }).name).toBe('Lucía')
    out.setVoice('Sam')
    out.speak('Hola', 'es') // Sam is English: not allowed for Spanish
    expect((spoken[2].voice as { name: string }).name).toBe('Lucía')
    out.setVoice(undefined)
    out.speak('Hola', 'es')
    expect((spoken[3].voice as { name: string }).name).toBe('Lucía')
  })

  it('tells when the list of voices changes (they load late)', () => {
    const out = createWebSpeechOutput()
    const cb = vi.fn()
    out.onVoicesChanged(cb)
    expect(synth.addEventListener).toHaveBeenCalledWith('voiceschanged', expect.any(Function))
    ;(synth.addEventListener.mock.calls.at(-1)![1] as () => void)()
    expect(cb).toHaveBeenCalled()
  })

  it('stop cancels speech', () => {
    createWebSpeechOutput().stop()
    expect(synth.cancel).toHaveBeenCalled()
  })

  it('fires onIdle only when the whole queue has finished', () => {
    const out = createWebSpeechOutput()
    const idle = vi.fn()
    out.onIdle(idle)
    out.speak('Uno.', 'es')
    out.speak('Dos.', 'es')
    spoken[0].onend?.()
    expect(idle).not.toHaveBeenCalled()
    spoken[1].onend?.()
    expect(idle).toHaveBeenCalledTimes(1)
  })

  it('does not fire onIdle after stop (the speech was interrupted)', () => {
    const out = createWebSpeechOutput()
    const idle = vi.fn()
    out.onIdle(idle)
    out.speak('Uno.', 'es')
    out.stop()
    spoken[0].onend?.()
    expect(idle).not.toHaveBeenCalled()
  })

  it('a failed utterance (e.g. no voice for the language) also counts as finished, so the lesson never hangs', () => {
    const out = createWebSpeechOutput()
    const idle = vi.fn()
    out.onIdle(idle)
    out.speak('Uno.', 'es')
    spoken[0].onerror?.()
    expect(idle).toHaveBeenCalledTimes(1)
  })

  it('isSupported is false without speechSynthesis', () => {
    vi.unstubAllGlobals()
    expect(createWebSpeechOutput().isSupported()).toBe(false)
  })
})
