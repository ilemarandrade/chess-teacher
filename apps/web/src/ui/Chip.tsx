import type { ReactNode } from 'react'

type Tone = 'ok' | 'now' | 'lock' | 'plain'

const TONES: Record<Tone, string> = {
  ok: 'bg-ink text-cream',
  now: 'bg-tan text-ink',
  lock: 'bg-cream text-brown border-dashed',
  plain: 'bg-paper text-ink',
}

export function Chip({ tone, icon, children }: { tone: Tone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap border-[3px] border-ink px-2.5 py-1 text-[13px] font-bold ${TONES[tone]}`}>
      {icon}
      {children}
    </span>
  )
}
