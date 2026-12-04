import type { ModuleInfo } from '../api/types'

// Modules unlock in order: the first is always open, the others once the previous one is completed.
export function isLocked(modules: ModuleInfo[], completed: string[], id: string): boolean {
  const i = modules.findIndex((m) => m.id === id)
  if (i < 0) return true
  if (i === 0 || completed.includes(id)) return false
  return !completed.includes(modules[i - 1].id)
}

export function allCompleted(modules: ModuleInfo[], completed: string[]): boolean {
  return modules.length > 0 && modules.every((m) => completed.includes(m.id))
}
