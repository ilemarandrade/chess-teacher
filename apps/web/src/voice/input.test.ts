import { afterEach, describe, expect, it, vi } from 'vitest'
import { createWebSpeechInput } from './input'

afterEach(() => vi.unstubAllGlobals())

describe('web speech input', () => {
  it('isSupported is false when SpeechRecognition does not exist (e.g. Firefox)', () => {
    expect(createWebSpeechInput().isSupported()).toBe(false)
  })

  it('listen resolves with the transcript', async () => {
    class Fake {
      lang = ''
      onresult: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      start() {
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: 'sí claro' }]] })
          this.onend?.()
        }, 0)
      }
      stop() {}
    }
    vi.stubGlobal('SpeechRecognition', Fake)
    const input = createWebSpeechInput()
    expect(input.isSupported()).toBe(true)
    expect(await input.listen('es', { timeoutMs: 1000 })).toBe('sí claro')
  })

  it('listen resolves with an empty string on silence (no result)', async () => {
    class Silent {
      onresult = null
      onerror = null
      onend: (() => void) | null = null
      start() {
        setTimeout(() => this.onend?.(), 0)
      }
      stop() {}
    }
    vi.stubGlobal('SpeechRecognition', Silent)
    expect(await createWebSpeechInput().listen('en', { timeoutMs: 1000 })).toBe('')
  })
})
