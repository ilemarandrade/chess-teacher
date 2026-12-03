import { describe, expect, it } from 'vitest'
import { copy } from '../src/lesson/copy'

describe.each(['es', 'en'] as const)('varied check-in phrases (%s)', (lang) => {
  for (const key of ['checkQuestion', 'closeQuestion'] as const) {
    it(`${key} never repeats the previous phrase and has several options`, () => {
      const seen: string[] = []
      for (let i = 0; i < 40; i++) seen.push(copy(lang)[key]())
      for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1])
      expect(new Set(seen).size).toBeGreaterThanOrEqual(3)
    })
  }
})
