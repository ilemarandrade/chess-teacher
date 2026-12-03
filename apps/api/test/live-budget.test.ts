import { describe, expect, it } from 'vitest'
import { createBudget } from '../src/live/budget'

const clock = (start = Date.UTC(2026, 11, 3, 10, 0, 0)) => {
  let t = start
  return { now: () => t, advance: (ms: number) => void (t += ms) }
}

describe('live budget', () => {
  it('allows perIpPerDay credentials per IP, then rejects with ip_limit', () => {
    const c = clock()
    const b = createBudget({ perIpPerDay: 2, globalPerDay: 100, cooldownMs: 1000, now: c.now })
    expect(b.tryIssue('1.1.1.1')).toEqual({ ok: true })
    expect(b.tryIssue('1.1.1.1')).toEqual({ ok: true })
    expect(b.tryIssue('1.1.1.1')).toEqual({ ok: false, reason: 'ip_limit' })
    expect(b.tryIssue('2.2.2.2')).toEqual({ ok: true }) // another visitor is unaffected
  })

  it('rejects everyone with global_limit once the daily total is spent', () => {
    const c = clock()
    const b = createBudget({ perIpPerDay: 5, globalPerDay: 2, cooldownMs: 1000, now: c.now })
    b.tryIssue('a')
    b.tryIssue('b')
    expect(b.tryIssue('c')).toEqual({ ok: false, reason: 'global_limit' })
  })

  it('a rejected attempt does not consume the budget', () => {
    const c = clock()
    const b = createBudget({ perIpPerDay: 1, globalPerDay: 2, cooldownMs: 1000, now: c.now })
    b.tryIssue('a')
    b.tryIssue('a') // rejected by ip_limit: must not count globally
    expect(b.tryIssue('b')).toEqual({ ok: true })
  })

  it('markAbuse puts the IP in cooldown until cooldownMs has passed', () => {
    const c = clock()
    const b = createBudget({ perIpPerDay: 10, globalPerDay: 100, cooldownMs: 60_000, now: c.now })
    b.markAbuse('a')
    expect(b.tryIssue('a')).toEqual({ ok: false, reason: 'cooldown' })
    c.advance(59_000)
    expect(b.tryIssue('a')).toEqual({ ok: false, reason: 'cooldown' })
    c.advance(2_000)
    expect(b.tryIssue('a')).toEqual({ ok: true })
  })

  it('counters reset at the next UTC day', () => {
    const c = clock(Date.UTC(2026, 11, 3, 23, 59, 0))
    const b = createBudget({ perIpPerDay: 1, globalPerDay: 1, cooldownMs: 1000, now: c.now })
    expect(b.tryIssue('a')).toEqual({ ok: true })
    expect(b.tryIssue('a').ok).toBe(false)
    c.advance(2 * 60 * 1000) // now 00:01 UTC of the next day
    expect(b.tryIssue('a')).toEqual({ ok: true })
  })
})
