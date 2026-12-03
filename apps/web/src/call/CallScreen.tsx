import { useState } from 'react'
import type { Lang } from '../api/types'
import { Board } from '../board/Board'
import { t } from '../i18n'
import type { StringKey } from '../i18n/strings'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Chip } from '../ui/Chip'
import { Segmented } from '../ui/Segmented'
import type { CallState } from './callState'
import { formatClock } from './formatClock'
import { moveLabel } from './moveLabel'
import type { useLiveCall } from './useLiveCall'

interface Props {
  lang: Lang
  title: string
  call: ReturnType<typeof useLiveCall>
  onExit(): void
}

const MAX_STRIKES = 3
const WARNING_TEXT: StringKey[] = ['warningsNone', 'warningsLeft2', 'warningsLeft1', 'warningsClosed']

function boardLabel(lang: Lang, board: NonNullable<CallState['board']>) {
  const label = moveLabel(board)
  return label.kind === 'start' ? t(lang, 'boardStart') : t(lang, 'boardMove', { n: label.n, total: label.total, san: label.san })
}

const Title = ({ children }: { children: string }) => <h1 className="font-sans text-2xl font-bold text-ink">{children}</h1>

export function CallScreen({ lang, title, call, onExit }: Props) {
  const { state } = call
  const [boardHidden, setBoardHidden] = useState(false)

  if (state.phase === 'idle') {
    return (
      <Card as="section" className="mx-auto flex max-w-md flex-col items-start gap-4">
        <Title>{title}</Title>
        <Button onClick={call.start}>{t(lang, 'callStart')}</Button>
      </Card>
    )
  }

  // Placeholders: the connecting, failed and ended panels arrive in the next task.
  if (state.phase !== 'in_call') {
    return (
      <Card as="section" className="mx-auto flex max-w-md flex-col items-start gap-4">
        <Title>{title}</Title>
        {state.phase === 'connecting' ? (
          <p role="status">{t(lang, 'loading')}</p>
        ) : (
          <>
            {state.phase === 'failed' && <p role="alert">{t(lang, 'errorGeneric')}</p>}
            <div className="flex flex-wrap gap-3">
              {state.phase === 'failed' && <Button onClick={call.start}>{t(lang, 'retry')}</Button>}
              <Button variant="secondary" onClick={onExit}>
                {t(lang, 'back')}
              </Button>
            </div>
          </>
        )}
      </Card>
    )
  }

  const showBoard = !boardHidden && state.board
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Title>{title}</Title>
          <Chip tone="solid">{t(lang, 'callLessonOf', { n: state.segment + 1, total: state.segmentCount })}</Chip>
        </div>
        <p className="font-sans text-lg font-bold tabular-nums text-ink">{t(lang, 'callTimeLeft', { time: formatClock(state.secondsLeft) })}</p>
      </header>

      <div className="grid gap-5 md:grid-cols-[minmax(0,360px)_1fr]">
        {showBoard && (
          <Card className="flex flex-col items-center gap-3">
            <Board fen={state.board!.fen} moves={state.board!.moves} applied={state.board!.applied} />
            <p className="font-bold text-ink">{boardLabel(lang, state.board!)}</p>
          </Card>
        )}

        <div className="flex flex-col gap-5">
          <Card as="section" aria-labelledby="call-captions">
            <h2 id="call-captions" className="mb-2 text-sm font-bold uppercase tracking-wide text-ink/70">
              {t(lang, 'captionsTutor')}
            </h2>
            <p aria-live="polite" className="min-h-12 text-lg text-ink">
              {state.caption?.text}
            </p>
          </Card>

          <Card as="section" aria-labelledby="call-warnings" className="flex flex-col gap-2">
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
        <Button variant="secondary" onClick={() => setBoardHidden((h) => !h)}>
          {t(lang, boardHidden ? 'showBoard' : 'hideBoard')}
        </Button>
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
