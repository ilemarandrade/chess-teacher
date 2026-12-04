import { useEffect, useRef, useState } from 'react'
import type { Lang } from '../api/types'
import { t } from '../i18n'
import type { StringKey } from '../i18n/strings'
import type { Progress } from '../store/progress'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { IconArrowLeft, IconArrowRight } from '../ui/icons'
import { Segmented } from '../ui/Segmented'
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
    <section className="flex w-full flex-1 flex-col items-center justify-center gap-4 px-4 py-[18px] font-sans text-ink md:gap-7 md:px-6 md:py-10">
      <ol aria-label={t(lang, 'tourListLabel')} className="m-0 flex w-full max-w-[760px] list-none flex-wrap gap-3 p-0">
        {Array.from({ length: STEPS }, (_, i) => {
          const n = i + 1
          const name = `${n}. ${t(lang, `tourStepName${n}` as StringKey)}`
          return (
            <li
              key={n}
              aria-current={n === step ? 'step' : undefined}
              className={`flex min-w-0 flex-[1_1_120px] flex-col gap-1.5 text-[13px] ${n === step ? 'font-bold' : 'font-medium'}`}
            >
              <div aria-hidden="true">
                <Segmented total={1} filled={n < step ? 1 : 0} current={n === step ? 0 : undefined} label={name} />
              </div>
              {name}
            </li>
          )
        })}
      </ol>
      <Card as="div" className="flex w-full max-w-[760px] min-w-0 flex-col gap-5 p-5 md:p-8">
        <p className="text-[13px] font-bold uppercase tracking-[.08em]">{t(lang, 'tourStepCount', { n: step, total: STEPS })}</p>
        <h1 ref={heading} tabIndex={-1} className="text-[34px] font-bold leading-[1.05] focus:outline-none md:text-4xl md:leading-[1.1]">
          {t(lang, `tourStep${step}Title` as StringKey)}
        </h1>
        <p className="text-[17px] leading-[1.45] md:text-lg">{t(lang, `tourStep${step}Body` as StringKey)}</p>
        {step === 2 && <MicTest lang={lang} startMeter={startMeter} />}
        <nav aria-label={t(lang, 'tourNavLabel')} className="mt-2 flex flex-wrap items-center gap-4">
          <Button variant="secondary" disabled={step === 1} onClick={() => setStep(step - 1)}>
            <IconArrowLeft size={20} />
            {t(lang, 'tourBack')}
          </Button>
          <Button onClick={last ? finish : () => setStep(step + 1)} icon={last ? undefined : <IconArrowRight size={20} />}>
            {t(lang, last ? 'finish' : 'next')}
          </Button>
          <button
            type="button"
            onClick={finish}
            className="ml-auto inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0 font-sans text-base font-bold text-ink underline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan"
          >
            {t(lang, 'tourSkip')}
          </button>
        </nav>
      </Card>
    </section>
  )
}
