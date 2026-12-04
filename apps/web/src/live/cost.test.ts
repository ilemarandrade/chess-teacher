import { describe, expect, it } from 'vitest'
import { createCostMeter, GEMINI_LIVE_PRICES } from './cost'

describe('cost meter', () => {
  const prices = { inputPerMillion: 3, outputPerMillion: 12 }

  it('starts at zero', () => {
    expect(createCostMeter(prices).summary(0)).toEqual({ inputTokens: 0, outputTokens: 0, seconds: 0, costUsd: 0 })
  })

  it('accumulates usage across add calls', () => {
    const m = createCostMeter(prices)
    m.add({ inputTokens: 1000, outputTokens: 500 })
    m.add({ inputTokens: 2000, outputTokens: 1500 })
    expect(m.summary(42)).toMatchObject({ inputTokens: 3000, outputTokens: 2000, seconds: 42 })
  })

  it('costs tokens x price / 1e6', () => {
    const m = createCostMeter(prices)
    m.add({ inputTokens: 1_000_000, outputTokens: 500_000 })
    expect(m.summary(60).costUsd).toBeCloseTo(3 + 6, 10)
  })

  it('exposes the documented gemini-4-live prices', () => {
    expect(GEMINI_LIVE_PRICES).toMatchObject({ inputPerMillion: 3, outputPerMillion: 12 })
  })
})
