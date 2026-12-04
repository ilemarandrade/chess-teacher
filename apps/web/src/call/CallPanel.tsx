import { useEffect, useRef } from 'react'
import type { Lang } from '../api/types'
import { t } from '../i18n'
import type { StringKey } from '../i18n/strings'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Chip } from '../ui/Chip'
import type { CallEnd, CallFailure } from './callState'

interface Props {
  lang: Lang
  failure?: CallFailure
  end?: CallEnd
  strikes: number
  hasNext: boolean
  moduleNumber: number
  onRetry(): void
  onBack(): void
  onNext(): void
}

type Action = 'retry' | 'next' | undefined
interface Spec {
  chip: StringKey
  tone: 'ok' | 'now' | 'lock'
  title: StringKey
  body: StringKey
  action?: { kind: Exclude<Action, undefined>; label: StringKey }
}

const FAILURES: Record<CallFailure, Spec> = {
  mic: { chip: 'panelChipError', tone: 'now', title: 'panelMicTitle', body: 'panelMicBody', action: { kind: 'retry', label: 'retryMic' } },
  connection: { chip: 'panelChipError', tone: 'now', title: 'panelConnectionTitle', body: 'panelConnectionBody', action: { kind: 'retry', label: 'retry' } },
  cut: { chip: 'panelChipError', tone: 'now', title: 'panelCutTitle', body: 'panelCutBody', action: { kind: 'retry', label: 'retry' } },
  limit_daily: { chip: 'panelChipLimit', tone: 'lock', title: 'panelDailyTitle', body: 'panelDailyBody' },
  limit_global: { chip: 'panelChipLimit', tone: 'lock', title: 'panelGlobalTitle', body: 'panelGlobalBody' },
  cooldown: { chip: 'panelChipLimit', tone: 'lock', title: 'panelCooldownTitle', body: 'panelCooldownBody' },
}

const ENDS: Record<CallEnd, Spec> = {
  finished: { chip: 'panelChipDone', tone: 'ok', title: 'panelFinishedTitle', body: 'panelFinishedBody', action: { kind: 'next', label: 'nextModule' } },
  off_topic_limit: { chip: 'panelChipEnded', tone: 'now', title: 'panelOffTopicTitle', body: 'panelOffTopicBody' },
  time_limit: { chip: 'panelChipEnded', tone: 'now', title: 'panelTimeTitle', body: 'panelTimeBody', action: { kind: 'retry', label: 'callAgain' } },
}

/** The result of a call that did not end by hanging up: failure, limit, or how the lesson ended. */
export function CallPanel({ lang, failure, end, strikes, hasNext, moduleNumber, onRetry, onBack, onNext }: Props) {
  const spec = failure ? FAILURES[failure] : end ? ENDS[end] : undefined
  const heading = useRef<HTMLHeadingElement>(null)
  // The panel replaces the in-call UI (the focused button vanishes), so focus lands on its heading.
  useEffect(() => {
    heading.current?.focus()
  }, [])
  if (!spec) return null
  const action = spec.action && (spec.action.kind !== 'next' || hasNext) ? spec.action : undefined
  const finished = end === 'finished'

  return (
    <div className="mx-auto flex w-full max-w-[1280px] justify-center px-6 py-10 max-md:px-3.5 max-md:py-6">
      <Card as="section" role={finished ? 'status' : 'alert'} className="flex w-full max-w-[680px] flex-col gap-[18px] p-9 max-md:p-5">
        <div>
          <Chip tone={spec.tone}>{t(lang, spec.chip)}</Chip>
        </div>
        <h1 ref={heading} tabIndex={-1} className="font-sans text-[30px] font-bold leading-[1.2] text-ink focus:outline-none">
          {t(lang, spec.title, { n: moduleNumber })}
        </h1>
        <p className="text-[20px] font-medium leading-[1.4] text-ink">{t(lang, spec.body)}</p>
        {end === 'off_topic_limit' && (
          <div className="border-[3px] border-ink bg-cream px-4 py-3.5 text-[17px] font-bold text-ink">{t(lang, 'panelStrikesUsed', { n: strikes })}</div>
        )}
        <div className="mt-auto flex flex-wrap gap-3.5 pt-2 max-md:flex-col [&>button]:max-md:w-full">
          {action && <Button onClick={action.kind === 'next' ? onNext : onRetry}>{t(lang, action.label)}</Button>}
          <Button variant="secondary" onClick={onBack}>
            {t(lang, 'lessonBackToModules')}
          </Button>
        </div>
      </Card>
    </div>
  )
}
