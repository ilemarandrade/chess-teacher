export interface Prices {
  inputPerMillion: number
  outputPerMillion: number
}

// gemini-4-live audio prices in USD per 1M tokens.
// Source: https://aistudio.google.com/docs/pricing (read 2026-12-03, see docs/superpowers/notes/2026-12-03-gemini-live-facts.md).
// The page shows no date, so compare the measured total against Google's bill.
export const GEMINI_LIVE_PRICES: Prices = { inputPerMillion: 3.0, outputPerMillion: 12.0 }

export function createCostMeter(prices: Prices) {
  let inputTokens = 0
  let outputTokens = 0
  return {
    add(u: { inputTokens: number; outputTokens: number }) {
      inputTokens += u.inputTokens
      outputTokens += u.outputTokens
    },
    summary(seconds: number) {
      const costUsd = (inputTokens * prices.inputPerMillion + outputTokens * prices.outputPerMillion) / 1e6
      return { inputTokens, outputTokens, seconds, costUsd }
    },
  }
}
