import { describe, expect, it } from 'vitest'
import { rmsLevel } from './levelMeter'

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
