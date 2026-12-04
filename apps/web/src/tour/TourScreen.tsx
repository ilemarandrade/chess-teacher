import { useEffect, useRef, useState } from 'react'
import type { Lang } from '../api/types'
import { t } from '../i18n'
import type { StringKey } from '../i18n/strings'
import type { Progress } from '../store/progress'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { MicTest } from './MicTest'
import type { startLevelMeter } from './levelMeter'

const STEPS = 5

interface Props {
  lang: Lang
  progress: Progress
  update(next: Progress): void
  onDone(): void
  startMeter?: typeof startLevelMeter
}

export function TourScreen({ lang, progress, update, onDone, startMeter }: Props) {
  const [step, setStep] = useState(1)
  const last = step === STEPS
  const heading = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)
  // Move focus to the new step's heading when the step changes (not on first mount).
  useEffect(() => {
    if (firstRender.current) return void (firstRender.current = false)
    heading.current?.focus()
  }, [step])
  const finish = () => {
    update({ ...progress, tourSeen: true })
    onDone()
  }
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8 font-sans text-ink">
      <Card as="div" className="p-5">
        <div className="flex flex-col gap-4">
          <p className="text-sm font-bold">{t(lang, 'tourStepCount', { n: step, total: STEPS })}</p>
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold focus:outline-none">{t(lang, `tourStep${step}Title` as StringKey)}</h1>
          <p className="text-lg">{t(lang, `tourStep${step}Body` as StringKey)}</p>
          {step === 2 && <MicTest lang={lang} startMeter={startMeter} />}
        </div>
      </Card>
      <nav aria-label={t(lang, 'tourNavLabel')} className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" onClick={finish}>
          {t(lang, 'tourSkip')}
        </Button>
        <div className="flex gap-3">
          <Button variant="secondary" disabled={step === 1} onClick={() => setStep(step - 1)}>
            {t(lang, 'tourBack')}
          </Button>
          <Button onClick={last ? finish : () => setStep(step + 1)}>{t(lang, last ? 'finish' : 'next')}</Button>
        </div>
      </nav>
    </section>
  )
}
