import { useEffect, useState } from 'react'
import type { Lang } from '../api/types'
import { t } from '../i18n'
import { Button } from '../ui/Button'
import { Chip } from '../ui/Chip'
import { IconCheck } from '../ui/icons'
import { HEARD_LEVEL, startLevelMeter } from './levelMeter'

// Bar heights (px) copied from Tour.dc.html; they light up left to right with the input level.
const BAR_HEIGHTS = [10, 18, 28, 40, 52, 44, 36, 48, 30, 22, 14, 10]
const BARS = BAR_HEIGHTS.length
const GAIN = 5 // speech RMS is small: stretch it so the bars move visibly

export function MicTest({ lang, startMeter = startLevelMeter }: { lang: Lang; startMeter?: typeof startLevelMeter }) {
  const [level, setLevel] = useState(0)
  const [heard, setHeard] = useState(false)
  const [state, setState] = useState<'starting' | 'running' | 'denied'>('starting')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    let handle: { stop(): void } | null = null
    startMeter((l) => {
      if (cancelled) return
      setLevel(l)
      if (l >= HEARD_LEVEL) setHeard(true)
    }).then(
      (h) => {
        if (cancelled) h.stop()
        else {
          handle = h
          setState('running')
        }
      },
      () => {
        if (!cancelled) setState('denied')
      },
    )
    return () => {
      cancelled = true
      handle?.stop()
    }
  }, [startMeter, attempt])

  if (state === 'denied') {
    return (
      <div role="alert" className="flex flex-col gap-3 border-[3px] border-ink bg-paper p-4">
        <strong>{t(lang, 'panelMicTitle')}</strong>
        <p>{t(lang, 'panelMicBody')}</p>
        <Button
          onClick={() => {
            setState('starting')
            setAttempt((n) => n + 1)
          }}
        >
          {t(lang, 'retryMic')}
        </Button>
      </div>
    )
  }

  const lit = Math.min(BARS, Math.round(level * GAIN * BARS))
  return (
    <div className="flex flex-wrap items-center gap-4 border-[3px] border-ink bg-cream p-4">
      <div
        role="meter"
        aria-label={t(lang, 'tourMicLevel')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(1, level * GAIN) * 100)}
        className="flex h-14 items-center gap-1.5"
      >
        {BAR_HEIGHTS.map((h, i) => (
          <i key={i} aria-hidden="true" className={`block w-3 ${i < lit ? 'bg-ink' : 'bg-tan'}`} style={{ height: h }} />
        ))}
      </div>
      {state === 'running' && <span className="font-bold">{t(lang, 'tourMicActive')}</span>}
      <span role="status" className="ml-auto">
        {heard && (
          <Chip tone="ok" icon={<IconCheck size={14} />}>
            {t(lang, 'tourHeard')}
          </Chip>
        )}
      </span>
    </div>
  )
}
