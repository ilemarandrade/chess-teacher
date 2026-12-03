import { describe, expect, it } from 'vitest'
import { floatToPcm16, fromBase64, pcm16ToFloat, toBase64 } from './pcm'

describe('pcm helpers', () => {
  it('round trips float → pcm16 → float within 1/32768', () => {
    const input = Float32Array.from([0, 0.5, -0.5, 0.123456, -0.987654])
    const back = pcm16ToFloat(floatToPcm16(input))
    input.forEach((v, i) => expect(Math.abs(back[i] - v)).toBeLessThanOrEqual(1 / 32768))
  })

  it('clips at ±1', () => {
    expect(Array.from(floatToPcm16(Float32Array.from([2, -2])))).toEqual([32767, -32768])
  })

  it('round trips bytes through base64', () => {
    const bytes = Uint8Array.from([0, 1, 2, 250, 255, 128])
    expect(Array.from(fromBase64(toBase64(bytes)))).toEqual(Array.from(bytes))
  })

  it('base64 of a large chunk does not overflow the call stack', () => {
    const big = new Uint8Array(200_000).fill(7)
    expect(fromBase64(toBase64(big)).length).toBe(200_000)
  })
})
