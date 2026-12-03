import { afterEach, describe, expect, it, vi } from 'vitest'
import { rmsLevel, startLevelMeter } from './levelMeter'

describe('rmsLevel', () => {
  it('is 0 for silence and for no samples', () => {
    expect(rmsLevel(new Float32Array([0, 0, 0]))).toBe(0)
    expect(rmsLevel(new Float32Array([]))).toBe(0)
  })
  it('is the root mean square', () => {
    expect(rmsLevel(new Float32Array([1, -1, 1, -1]))).toBe(1)
    expect(rmsLevel(new Float32Array([0.5, -0.5]))).toBe(0.5)
  })
})

describe('startLevelMeter', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('stops every track and rejects when the audio context cannot be created', async () => {
    const track = { stop: vi.fn() }
    const stream = { getTracks: () => [track, track] }
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => stream) } })
    vi.stubGlobal('AudioContext', function () {
      throw new Error('no audio')
    })
    await expect(startLevelMeter(() => {})).rejects.toThrow('no audio')
    expect(track.stop).toHaveBeenCalledTimes(2)
  })
  it('resumes the context and closes it when the graph cannot be built', async () => {
    const track = { stop: vi.fn() }
    const stream = { getTracks: () => [track] }
    const context = {
      resume: vi.fn(async () => {}),
      close: vi.fn(async () => {}),
      createMediaStreamSource: () => {
        throw new Error('no source')
      },
    }
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn(async () => stream) } })
    vi.stubGlobal('AudioContext', function () {
      return context
    })
    await expect(startLevelMeter(() => {})).rejects.toThrow('no source')
    expect(context.resume).toHaveBeenCalledTimes(1)
    expect(context.close).toHaveBeenCalledTimes(1)
    expect(track.stop).toHaveBeenCalledTimes(1)
  })
})
