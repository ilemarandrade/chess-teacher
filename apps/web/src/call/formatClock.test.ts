import { describe, expect, it } from 'vitest'
import { formatClock } from './formatClock'

describe('formatClock', () => {
  it('formats minutes and seconds with two digits', () => {
    expect(formatClock(760)).toBe('12:40')
    expect(formatClock(5)).toBe('00:05')
    expect(formatClock(0)).toBe('00:00')
  })
  it('never goes negative', () => {
    expect(formatClock(-3)).toBe('00:00')
  })
})
