import { describe, expect, it } from 'vitest'

describe('web test setup', () => {
  it('runs vitest with jsdom', () => {
    expect(typeof document).toBe('object')
  })
})
