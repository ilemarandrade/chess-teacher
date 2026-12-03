import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Progress } from '../store/progress'
import { requestMic, shouldAutoStart, tourSteps } from './steps'

const progress = (tourSeen: boolean): Progress => ({ name: 'Ana', lang: 'es', tourSeen, completed: [], segmentByModule: {} })

afterEach(() => vi.unstubAllGlobals())

describe('tour', () => {
  it('has the same 6 steps in es and en, in order', () => {
    const targets = ['module-map', 'progress-bar', 'lesson-controls', 'talk-button', 'board', 'exam-button']
    expect(tourSteps('es').map((s) => s.target)).toEqual(targets)
    expect(tourSteps('en').map((s) => s.target)).toEqual(targets)
    for (const s of [...tourSteps('es'), ...tourSteps('en')]) expect(s.title && s.body).toBeTruthy()
  })

  it('the talk-button step requests the microphone and tests the voice', () => {
    const talk = tourSteps('es').find((s) => s.target === 'talk-button')!
    expect(talk.onEnter).toEqual(['requestMic', 'testVoice'])
  })

  it('auto-starts only when the tour has not been seen', () => {
    expect(shouldAutoStart(progress(false))).toBe(true)
    expect(shouldAutoStart(progress(true))).toBe(false)
  })

  it('requestMic does not throw when the permission is denied', async () => {
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(new Error('denied')) } })
    expect(await requestMic()).toBe(false)
  })

  it('requestMic returns true and releases the microphone when granted', async () => {
    const stop = vi.fn()
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] }) } })
    expect(await requestMic()).toBe(true)
    expect(stop).toHaveBeenCalled()
  })
})
