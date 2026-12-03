import type { ReactNode } from 'react'

type Tone = 'solid' | 'accent' | 'locked' | 'plain'

const TONES: Record<Tone, string> = {
  solid: 'bg-ink text-paper',
  accent: 'bg-tan text-ink',
  locked: 'bg-cream text-ink/60 border-dashed',
  plain: 'bg-paper text-ink',
}

export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${TONES[tone]}`}>
      {children}
    </span>
  )
}
