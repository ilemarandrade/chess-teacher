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
  tone: 'solid' | 'accent' | 'plain'
  title: StringKey
  body: StringKey
  action?: { kind: Exclude<Action, undefined>; label: StringKey }
}

const FAILURES: Record<CallFailure, Spec> = {
  mic: { chip: 'panelChipError', tone: 'solid', title: 'panelMicTitle', body: 'panelMicBody', action: { kind: 'retry', label: 'retryMic' } },
  connection: { chip: 'panelChipError', tone: 'solid', title: 'panelConnectionTitle', body: 'panelConnectionBody', action: { kind: 'retry', label: 'retry' } },
  cut: { chip: 'panelChipError', tone: 'solid', title: 'panelCutTitle', body: 'panelCutBody', action: { kind: 'retry', label: 'retry' } },
  limit_daily: { chip: 'panelChipLimit', tone: 'accent', title: 'panelDailyTitle', body: 'panelDailyBody' },
  limit_global: { chip: 'panelChipLimit', tone: 'accent', title: 'panelGlobalTitle', body: 'panelGlobalBody' },
  cooldown: { chip: 'panelChipLimit', tone: 'accent', title: 'panelCooldownTitle', body: 'panelCooldownBody' },
}

const ENDS: Record<CallEnd, Spec> = {
  finished: { chip: 'panelChipDone', tone: 'accent', title: 'panelFinishedTitle', body: 'panelFinishedBody', action: { kind: 'next', label: 'nextModule' } },
  off_topic_limit: { chip: 'panelChipEnded', tone: 'solid', title: 'panelOffTopicTitle', body: 'panelOffTopicBody' },
  time_limit: { chip: 'panelChipEnded', tone: 'plain', title: 'panelTimeTitle', body: 'panelTimeBody', action: { kind: 'retry', label: 'continueModule' } },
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
    <Card as="section" role={finished ? 'status' : 'alert'} className="mx-4 my-6 flex max-w-md flex-col items-start gap-4 md:mx-auto">
      <Chip tone={spec.tone}>{t(lang, spec.chip)}</Chip>
      <h1 ref={heading} tabIndex={-1} className="font-sans text-2xl font-bold text-ink focus:outline-none">{t(lang, spec.title, { n: moduleNumber })}</h1>
      <p className="text-ink">{t(lang, spec.body)}</p>
      {end === 'off_topic_limit' && <p className="font-bold text-ink">{t(lang, 'panelStrikesUsed', { n: strikes })}</p>}
      <div className="flex flex-wrap gap-3">
        {action && <Button onClick={action.kind === 'next' ? onNext : onRetry}>{t(lang, action.label)}</Button>}
        <Button variant="secondary" onClick={onBack}>
          {t(lang, 'back')}
        </Button>
      </div>
    </Card>
  )
}
