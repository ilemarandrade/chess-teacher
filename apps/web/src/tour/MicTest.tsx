import { useEffect, useState } from 'react'
import type { Lang } from '../api/types'
import { t } from '../i18n'
import { Button } from '../ui/Button'
import { HEARD_LEVEL, startLevelMeter } from './levelMeter'

const BARS = 10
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
    <div className="flex flex-col gap-3">
      <p>{t(lang, 'tourMicPrompt')}</p>
      <div
        role="meter"
        aria-label={t(lang, 'tourMicLevel')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(1, level * GAIN) * 100)}
        className="flex h-16 items-end gap-1"
      >
        {Array.from({ length: BARS }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={`flex-1 border-[3px] border-ink ${i < lit ? 'bg-brown' : 'bg-paper'}`}
            // taller towards the right, like a classic level meter
            style={{ height: `${30 + i * 7}%` }}
          />
        ))}
      </div>
      <p role="status" className="min-h-6 font-bold">
        {heard ? t(lang, 'tourHeard') : ''}
      </p>
    </div>
  )
}
