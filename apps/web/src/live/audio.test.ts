import { afterEach, describe, expect, it, vi } from 'vitest'
import { startMicrophone } from './audio'

describe('startMicrophone', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('stops the tracks and closes the context when the worklet cannot load', async () => {
    const track = { stop: vi.fn() }
    const stream = { getTracks: () => [track, track] }
    const context = {
      audioWorklet: { addModule: vi.fn(async () => Promise.reject(new Error('no worklet'))) },
      close: vi.fn(async () => {}),
    }
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => stream) } })
    vi.stubGlobal('AudioContext', function () {
      return context
    })
    await expect(startMicrophone(() => {})).rejects.toThrow('no worklet')
    expect(track.stop).toHaveBeenCalledTimes(2)
    expect(context.close).toHaveBeenCalledTimes(1)
  })

  it('stops the tracks when the audio context cannot be created', async () => {
    const track = { stop: vi.fn() }
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [track] })) } })
    vi.stubGlobal('AudioContext', function () {
      throw new Error('no audio')
    })
    await expect(startMicrophone(() => {})).rejects.toThrow('no audio')
    expect(track.stop).toHaveBeenCalledTimes(1)
  })
})
