// Cost guard for live credentials. Every live minute costs money, so issuing a credential is
// limited per visitor (IP), globally per day, and a visitor who got the call closed for
// repeated off-topic questions waits before getting another one. In memory only: it resets
// when the server restarts, which is fine for a portfolio demo.

export type BudgetRejection = 'ip_limit' | 'global_limit' | 'cooldown'

export interface Budget {
  tryIssue(ip: string): { ok: true } | { ok: false; reason: BudgetRejection }
  markAbuse(ip: string): void
}

export function createBudget(opts: {
  perIpPerDay: number
  globalPerDay: number
  cooldownMs: number
  now?: () => number
}): Budget {
  const now = opts.now ?? Date.now
  let day = ''
  let globalCount = 0
  const perIp = new Map<string, number>()
  const cooldownUntil = new Map<string, number>()

  // Counters belong to a UTC day; a new day starts them from zero.
  const rollDay = () => {
    const today = new Date(now()).toISOString().slice(0, 10)
    if (today === day) return
    day = today
    globalCount = 0
    perIp.clear()
  }

  return {
    tryIssue(ip) {
      rollDay()
      if ((cooldownUntil.get(ip) ?? 0) > now()) return { ok: false, reason: 'cooldown' }
      if ((perIp.get(ip) ?? 0) >= opts.perIpPerDay) return { ok: false, reason: 'ip_limit' }
      if (globalCount >= opts.globalPerDay) return { ok: false, reason: 'global_limit' }
      perIp.set(ip, (perIp.get(ip) ?? 0) + 1)
      globalCount++
      return { ok: true }
    },
    markAbuse(ip) {
      cooldownUntil.set(ip, now() + opts.cooldownMs)
    },
  }
}
