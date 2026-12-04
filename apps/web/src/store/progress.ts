import type { Lang } from '../api/types'

export interface Progress {
  name: string
  lang: Lang
  tourSeen: boolean
  /** ids of finished modules */
  completed: string[]
  /** segment reached in each module still in progress (removed when completed) */
  segmentByModule: Record<string, number>
  /** Name of the voice the student picked; absent = automatic. */
  voiceName?: string
  examResult?: { percent: number; passed: boolean; at: string }
}

// Where the progress lives. Only the localStorage adapter exists now; a server
// or database adapter can implement the same interface later.
export interface ProgressStore {
  load(): Progress | null
  save(p: Progress): void
  clear(): void
}

/** Marks a module as finished (once) and forgets its in-progress segment. */
export function completeModule(p: Progress, moduleId: string): Progress {
  const { [moduleId]: _drop, ...segmentByModule } = p.segmentByModule
  return { ...p, completed: p.completed.includes(moduleId) ? p.completed : [...p.completed, moduleId], segmentByModule }
}

function isProgress(x: unknown): x is Progress {
  const p = x as Progress
  return (
    !!p &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    (p.lang === 'es' || p.lang === 'en') &&
    typeof p.tourSeen === 'boolean' &&
    Array.isArray(p.completed) &&
    p.completed.every((id) => typeof id === 'string') &&
    typeof p.segmentByModule === 'object' &&
    p.segmentByModule !== null
  )
}

export function createLocalStorageStore(key = 'chess-teacher:v1'): ProgressStore {
  return {
    load() {
      try {
        const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
        return isProgress(parsed) ? parsed : null // corrupt or invalid → treated as "no data"
      } catch {
        return null
      }
    },
    save: (p) => localStorage.setItem(key, JSON.stringify(p)),
    clear: () => localStorage.removeItem(key),
  }
}
