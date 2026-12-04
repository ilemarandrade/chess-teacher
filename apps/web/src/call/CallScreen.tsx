import { useState } from 'react'
import type { Lang } from '../api/types'
import { Board } from '../board/Board'
import { t } from '../i18n'
import type { StringKey } from '../i18n/strings'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Chip } from '../ui/Chip'
import { Segmented } from '../ui/Segmented'
import { CallPanel } from './CallPanel'
import type { CallState } from './callState'
import { formatClock } from './formatClock'
import { moveLabel } from './moveLabel'
import type { useLiveCall } from './useLiveCall'

interface Props {
  lang: Lang
  title: string
  call: ReturnType<typeof useLiveCall>
  /** 1-based position of the module in the course. */
  moduleNumber: number
  hasNext: boolean
  onNext(): void
  onExit(): void
}

const MAX_STRIKES = 3
const WARNING_TEXT: StringKey[] = ['warningsNone', 'warningsLeft2', 'warningsLeft1', 'warningsClosed']

function boardLabel(lang: Lang, board: NonNullable<CallState['board']>) {
  const label = moveLabel(board)
  return label.kind === 'start' ? t(lang, 'boardStart') : t(lang, 'boardMove', { n: label.n, total: label.total, san: label.san })
}

const Title = ({ children }: { children: string }) => <h1 className="font-sans text-2xl font-bold text-ink">{children}</h1>

export function CallScreen({ lang, title, call, moduleNumber, hasNext, onNext, onExit }: Props) {
  const { state } = call
  const [boardHidden, setBoardHidden] = useState(false)

  if (state.phase === 'idle') {
    return (
      <Card as="section" className="p-5 mx-4 my-6 flex max-w-md flex-col items-start gap-4 md:mx-auto">
        <Title>{title}</Title>
        <div className="flex flex-wrap gap-3">
          <Button onClick={call.start}>{t(lang, 'callStart')}</Button>
          <Button variant="secondary" onClick={onExit}>
            {t(lang, 'callBack')}
          </Button>
        </div>
      </Card>
    )
  }

  if (state.phase === 'connecting') {
    const steps: StringKey[] = ['connStep1', 'connStep2', 'connStep3']
    return (
      <Card as="section" aria-label={t(lang, 'connStepsLabel')} className="p-5 mx-4 my-6 flex max-w-md flex-col items-start gap-4 md:mx-auto">
        <Title>{title}</Title>
        <ol className="flex w-full flex-col gap-2">
          {steps.map((key, i) => {
            const n = i + 1
            const current = n === state.step
            const done = n < state.step
            return (
              <li
                key={key}
                aria-current={current ? 'step' : undefined}
                className={`flex min-h-11 items-center gap-3 border-[3px] border-ink px-3 py-2 font-bold ${current ? 'bg-tan text-ink' : done ? 'bg-paper text-ink' : 'bg-cream text-ink/60'}`}
              >
                <span aria-hidden="true">{done ? '✓' : n}</span>
                {done && <span className="sr-only">{t(lang, 'connDone')}: </span>}
                {t(lang, key)}
              </li>
            )
          })}
        </ol>
        <p role="status" className="sr-only">
          {t(lang, steps[Math.min(Math.max(state.step, 1), steps.length) - 1])}
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            call.hangUp()
            onExit()
          }}
        >
          {t(lang, 'cancel')}
        </Button>
      </Card>
    )
  }

  // A manual hang up (ended without a reason) is handled by the caller, which leaves the screen.
  if (state.phase === 'failed' || (state.phase === 'ended' && state.endReason)) {
    return (
      <CallPanel
        lang={lang}
        failure={state.failure}
        end={state.endReason}
        strikes={state.strikes}
        hasNext={hasNext}
        moduleNumber={moduleNumber}
        onRetry={call.start}
        onBack={onExit}
        onNext={onNext}
      />
    )
  }

  if (state.phase !== 'in_call') return null

  const showBoard = !boardHidden && state.board
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Title>{title}</Title>
          <Chip tone="ok">{t(lang, 'callLessonOf', { n: state.segment + 1, total: state.segmentCount })}</Chip>
        </div>
        <p className="font-sans text-lg font-bold tabular-nums text-ink">{t(lang, 'callTimeLeft', { time: formatClock(state.secondsLeft) })}</p>
      </header>

      <div className={`grid gap-5 ${showBoard ? 'md:grid-cols-[minmax(0,360px)_1fr]' : ''}`}>
        {showBoard && (
          <Card className="p-5 flex flex-col items-center gap-3">
            <Board fen={state.board!.fen} moves={state.board!.moves} applied={state.board!.applied} />
            <p className="font-bold text-ink">{boardLabel(lang, state.board!)}</p>
          </Card>
        )}

        <div className="flex flex-col gap-5">
          <Card as="section" aria-labelledby="call-captions" className="p-5">
            <h2 id="call-captions" className="mb-2 text-sm font-bold uppercase tracking-wide text-ink/70">
              {t(lang, 'captionsTutor')}
            </h2>
            <p aria-live="polite" className="min-h-12 text-lg text-ink">
              {state.caption && <span className="font-bold">{t(lang, state.caption.role === 'tutor' ? 'captionTutorLabel' : 'captionYou')}: </span>}
              {state.caption?.text}
            </p>
          </Card>

          <Card as="section" aria-labelledby="call-warnings" className="p-5 flex flex-col gap-2">
            <h2 id="call-warnings" className="text-sm font-bold uppercase tracking-wide text-ink/70">
              {t(lang, 'callWarnings')}
            </h2>
            <Segmented total={MAX_STRIKES} filled={state.strikes} label={`${t(lang, 'callWarnings')} ${state.strikes}/${MAX_STRIKES}`} />
            <p className="font-bold text-ink">{t(lang, WARNING_TEXT[state.strikes])}</p>
            <p className="text-sm text-ink/70">{t(lang, 'warningsHint')}</p>
          </Card>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" aria-pressed={state.muted} onClick={() => call.setMuted(!state.muted)}>
          {t(lang, state.muted ? 'unmuteMic' : 'muteMic')}
        </Button>
        {state.board && (
          <Button variant="secondary" onClick={() => setBoardHidden((h) => !h)}>
            {t(lang, boardHidden ? 'showBoard' : 'hideBoard')}
          </Button>
        )}
        <Button
          variant="danger"
          onClick={() => {
            call.hangUp()
            onExit()
          }}
        >
          {t(lang, 'hangUp')}
        </Button>
      </div>
    </section>
  )
}
