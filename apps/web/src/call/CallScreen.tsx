import { useState, type ReactNode } from 'react'
import type { Lang } from '../api/types'
import { Board } from '../board/Board'
import { t } from '../i18n'
import type { StringKey } from '../i18n/strings'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Chip } from '../ui/Chip'
import { IconArrowLeft, IconBoard, IconClock, IconMic, IconMicOff, IconPhone, IconWave } from '../ui/icons'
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

const FOCUS = 'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan'
const KNIGHT = '\u265E\uFE0E'
const EYEBROW = 'font-bold uppercase tracking-[.08em]'

interface BarClock {
  segment: number
  segmentCount: number
  secondsLeft: number
}

// Canvas `.sub`: back to the modules, module name, lesson chip and time left (the last two only while in a call).
function ShellBar({ lang, title, moduleNumber, onExit, clock }: { lang: Lang; title: string; moduleNumber: number; onExit(): void; clock?: BarClock }) {
  return (
    <div className="border-b-[3px] border-ink bg-cream">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-2 px-3.5 py-2.5 md:gap-3 md:px-7 md:py-3">
        <button
          type="button"
          aria-label={t(lang, 'lessonBackToModules')}
          onClick={onExit}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 border-[3px] border-ink bg-paper px-3.5 py-2 font-sans text-sm font-medium text-ink shadow-[3px_3px_0_#1A1512] hover:bg-cream max-md:w-11 max-md:justify-center max-md:px-0 ${FOCUS}`}
        >
          <IconArrowLeft />
          <span className="max-md:hidden">{t(lang, 'modulesBar')}</span>
        </button>
        <p className="flex-1 font-sans text-[15px] font-bold leading-[1.15] text-ink md:flex-none md:text-lg">
          {t(lang, 'lessonModuleShort', { n: moduleNumber })}
          <span className="max-md:hidden"> · </span>
          <span className="block text-[13px] font-medium md:inline md:text-lg md:font-bold">{title}</span>
        </p>
        {clock && (
          <>
            {clock.segmentCount > 0 && (
              <span className="max-md:hidden">
                <Chip tone="plain">{t(lang, 'callLessonOf', { n: clock.segment + 1, total: clock.segmentCount })}</Chip>
              </span>
            )}
            <div className="flex-1 max-md:hidden" />
            <Chip tone="plain" icon={<IconClock size={15} />}>
              <span className="max-md:hidden">{t(lang, 'callTimeLeftBefore')}</span>
              {formatClock(clock.secondsLeft)}
              <span className="max-md:hidden">{t(lang, 'callTimeLeftAfter')}</span>
            </Chip>
          </>
        )}
      </div>
    </div>
  )
}

const Avatar = ({ className }: { className: string }) => (
  <div aria-hidden="true" className={`flex flex-none items-center justify-center bg-ink leading-none text-cream ${className}`}>
    {KNIGHT}
  </div>
)

// Canvas `.ctl` / `.ctl.end`. `panel` is the board layout (icon-only on mobile); otherwise the labels always show.
function Controls({ lang, call, boardHidden, onToggleBoard, onExit, panel }: {
  lang: Lang
  call: ReturnType<typeof useLiveCall>
  boardHidden: boolean
  onToggleBoard(): void
  onExit(): void
  panel: boolean
}) {
  const { state } = call
  const ctl = `inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2.5 border-[3px] border-ink px-[18px] py-2.5 font-sans text-base font-bold shadow-[4px_4px_0_#1A1512] ${FOCUS}`
  const plain = `${ctl} bg-paper text-ink hover:bg-cream${panel ? ' max-md:flex-1 max-md:p-2' : ''}`
  const hide = panel ? 'max-md:hidden' : ''
  const icon = panel ? 'max-md:size-[22px]' : ''
  const MicIcon = state.muted ? IconMicOff : IconMic
  const wrap = panel
    ? 'mt-auto flex flex-wrap gap-3 max-md:order-3 max-md:sticky max-md:bottom-0 max-md:-mx-3.5 max-md:-mb-3.5 max-md:flex-nowrap max-md:gap-2.5 max-md:border-t-[3px] max-md:border-ink max-md:bg-paper max-md:px-3.5 max-md:py-3'
    : 'flex flex-wrap justify-center gap-3'
  return (
    <div className={wrap}>
      <button type="button" className={plain} aria-label={t(lang, state.muted ? 'unmuteMic' : 'muteMic')} aria-pressed={state.muted} onClick={() => call.setMuted(!state.muted)}>
        <MicIcon className={icon} />
        <span className={hide}>{t(lang, state.muted ? 'unmuteShort' : 'muteShort')}</span>
      </button>
      {state.board && (
        <button type="button" className={plain} aria-label={t(lang, boardHidden ? 'showBoard' : 'hideBoard')} onClick={onToggleBoard}>
          <IconBoard className={icon} />
          <span className={hide}>{t(lang, boardHidden ? 'showBoard' : 'hideBoard')}</span>
        </button>
      )}
      <button
        type="button"
        className={`${ctl} bg-brown text-cream hover:bg-ink${panel ? ' md:ml-auto max-md:flex-[1.4] max-md:p-2' : ''}`}
        onClick={() => {
          call.hangUp()
          onExit()
        }}
      >
        <IconPhone />
        {t(lang, 'hangUp')}
      </button>
    </div>
  )
}

// Canvas subtitles card. The eyebrow names who is speaking; the live region keeps the speaker for screen readers.
function Captions({ lang, caption, className, textClass }: { lang: Lang; caption: CallState['caption']; className: string; textClass: string }) {
  const speaker = t(lang, caption?.role === 'student' ? 'captionYou' : 'captionTutorLabel')
  return (
    <section aria-labelledby="call-captions" className={`w-full border-[3px] border-ink text-left ${className}`}>
      <h2 id="call-captions" className={`${EYEBROW} mb-1 text-xs md:mb-1.5 md:text-[13px]`}>
        {`${t(lang, 'captionsTutor')} · ${speaker}`}
      </h2>
      <p aria-live="polite" className={`min-h-[1.4em] font-medium text-ink ${textClass}`}>
        {caption && <span className="sr-only">{speaker}: </span>}
        {caption?.text}
      </p>
    </section>
  )
}

const Shell = ({ children }: { children: ReactNode }) => <div className="flex flex-col">{children}</div>

export function CallScreen({ lang, title, call, moduleNumber, hasNext, onNext, onExit }: Props) {
  const { state } = call
  const [boardHidden, setBoardHidden] = useState(false)

  const bar = <ShellBar lang={lang} title={title} moduleNumber={moduleNumber} onExit={onExit} />

  if (state.phase === 'idle') {
    return (
      <Shell>
        {bar}
        <main className="mx-auto flex w-full max-w-[1280px] justify-center px-6 py-10 max-md:px-3.5 max-md:py-6">
          <Card as="section" className="flex w-full max-w-[680px] flex-col items-center gap-[22px] p-9 text-center max-md:p-5">
            <h1 className="font-sans text-[30px] font-bold leading-[1.2] text-ink">{title}</h1>
            <div className="flex flex-wrap justify-center gap-3.5">
              <Button onClick={call.start}>{t(lang, 'callStart')}</Button>
              <Button variant="secondary" onClick={onExit}>
                {t(lang, 'callBack')}
              </Button>
            </div>
          </Card>
        </main>
      </Shell>
    )
  }

  if (state.phase === 'connecting') {
    const steps: StringKey[] = ['connStep1', 'connStep2', 'connStep3']
    return (
      <Shell>
        {bar}
        <div className="mx-auto flex w-full max-w-[1280px] justify-center px-6 py-10 max-md:px-3.5 max-md:py-6">
          <Card as="section" aria-label={t(lang, 'connStepsLabel')} className="flex w-full max-w-[680px] flex-col gap-[18px] p-9 max-md:p-5">
            <div>
              <Chip tone="now">{t(lang, 'connChip')}</Chip>
            </div>
            <h1 className="font-sans text-[30px] font-bold leading-[1.2] text-ink">{t(lang, 'connTitle')}</h1>
            <ol className="flex flex-col gap-3.5">
              {steps.map((key, i) => {
                const n = i + 1
                const current = n === state.step
                const done = n < state.step
                const box = done ? 'border-solid bg-ink text-cream' : current ? 'border-solid bg-tan text-ink' : 'border-dashed bg-cream text-brown'
                return (
                  <li key={key} aria-current={current ? 'step' : undefined} className={`flex min-h-11 items-center gap-3.5 text-[19px] text-ink ${current ? 'font-bold' : 'font-medium'}`}>
                    <span aria-hidden="true" className={`flex size-10 flex-none items-center justify-center border-[3px] border-ink text-lg font-bold ${box}`}>
                      {n}
                    </span>
                    {done && <span className="sr-only">{t(lang, 'connDone')}: </span>}
                    {t(lang, key)}
                  </li>
                )
              })}
            </ol>
            <p role="status" className="sr-only">
              {t(lang, steps[Math.min(Math.max(state.step, 1), steps.length) - 1])}
            </p>
            <div className="mt-auto pt-2">
              <Button
                variant="secondary"
                className="max-md:w-full"
                onClick={() => {
                  call.hangUp()
                  onExit()
                }}
              >
                {t(lang, 'cancel')}
              </Button>
            </div>
          </Card>
        </div>
      </Shell>
    )
  }

  // A manual hang up (ended without a reason) is handled by the caller, which leaves the screen.
  if (state.phase === 'failed' || (state.phase === 'ended' && state.endReason)) {
    return (
      <Shell>
        {bar}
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
      </Shell>
    )
  }

  if (state.phase !== 'in_call') return null

  const showBoard = !boardHidden && state.board
  const clock: BarClock = { segment: state.segment, segmentCount: state.segmentCount, secondsLeft: state.secondsLeft }
  const inCallTime = t(lang, 'callInCall', { time: formatClock(Math.max(0, state.maxSeconds - state.secondsLeft)) })
  const controls = (panel: boolean) => (
    <Controls lang={lang} call={call} boardHidden={boardHidden} onToggleBoard={() => setBoardHidden((h) => !h)} onExit={onExit} panel={panel} />
  )

  return (
    <Shell>
      <ShellBar lang={lang} title={title} moduleNumber={moduleNumber} onExit={onExit} clock={clock} />
      <h1 className="sr-only">{title}</h1>
      {showBoard ? (
        <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-3.5 p-3.5 md:flex-row md:flex-wrap md:items-stretch md:gap-7 md:p-7">
          <Card className="flex flex-col gap-3.5 self-center p-2.5 max-md:shadow-[4px_4px_0_#1A1512] md:flex-[0_1_auto] md:self-start md:p-[18px]">
            <div className="w-[318px] max-w-full border-[3px] border-ink md:w-[480px]">
              <Board fen={state.board!.fen} moves={state.board!.moves} applied={state.board!.applied} width="100%" />
            </div>
            <p className="text-base font-bold text-ink max-md:sr-only">{boardLabel(lang, state.board!)}</p>
          </Card>

          <section className="contents md:flex md:flex-[1_1_380px] md:flex-col md:gap-[18px] md:border-[3px] md:border-ink md:bg-paper md:p-6 md:shadow-card">
            <div className="flex flex-wrap items-center gap-4 max-md:hidden">
              <Avatar className="size-14 text-[38px]" />
              <div>
                <div className="text-xl font-bold text-ink">{t(lang, 'captionTutorLabel')}</div>
                <div className="text-sm text-ink">{inCallTime}</div>
              </div>
              <div className="flex-1" />
              <IconWave size={44} />
            </div>

            <section aria-labelledby="call-warnings" className="flex flex-wrap items-center gap-3.5 max-md:order-2">
              <h2 id="call-warnings" className={`${EYEBROW} text-[13px]`}>
                {t(lang, 'callWarnings')}
              </h2>
              <div className="w-[150px]">
                <Segmented total={MAX_STRIKES} filled={state.strikes} label={`${t(lang, 'callWarnings')} ${state.strikes}/${MAX_STRIKES}`} />
              </div>
              <span className="text-[15px] font-bold text-ink">{t(lang, WARNING_TEXT[state.strikes])}</span>
              <span className="text-sm font-medium text-brown">{t(lang, 'warningsHint')}</span>
            </section>

            <Captions lang={lang} caption={state.caption} className="bg-paper px-3.5 py-3 max-md:order-1 md:bg-cream md:px-[18px] md:py-4" textClass="text-[17px] leading-[1.35] md:text-[22px] md:leading-[1.4]" />

            {controls(true)}
          </section>
        </main>
      ) : (
        <main className="mx-auto flex w-full max-w-[1280px] justify-center px-6 py-10 max-md:px-3.5 max-md:py-6">
          <Card as="section" className="flex w-full max-w-[680px] flex-col items-center gap-[22px] p-9 text-center max-md:p-5">
            <Avatar className="size-24 text-[68px]" />
            <div>
              <div className="text-[26px] font-bold text-ink">{t(lang, 'captionTutorLabel')}</div>
              <div className="text-[15px] text-ink">{inCallTime}</div>
            </div>
            <IconWave size={44} />
            <Captions lang={lang} caption={state.caption} className="bg-cream px-[18px] py-4" textClass="text-2xl leading-[1.4]" />
            {controls(false)}
          </Card>
        </main>
      )}
    </Shell>
  )
}
