import { useState, type ReactNode } from 'react'
import type { Lang, ModuleInfo } from '../api/types'
import { t } from '../i18n'
import { isLocked } from '../app/unlock'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Chip } from '../ui/Chip'
import { IconArrowRight, IconCheck, IconLock } from '../ui/icons'
import { Segmented } from '../ui/Segmented'
import type { Progress } from '../store/progress'

interface Props {
  lang: Lang
  modules: ModuleInfo[]
  progress: Progress
  onOpen: (moduleId: string) => void
  onExam: () => void
}

// Canvas `.mc` (module card). Mobile (`ModulosMovil`): padding 14, gap 8, shadow 4px.
const MC =
  'flex w-full min-w-0 flex-col gap-3 p-5 text-left font-sans text-base text-ink border-[3px] ' +
  'max-md:gap-2 max-md:p-3.5'
const MC_OPEN =
  'cursor-pointer border-ink shadow-[6px_6px_0_#1A1512] max-md:shadow-[4px_4px_0_#1A1512] ' +
  'hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[8px_8px_0_#1A1512] ' +
  'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan'
const MC_LOCKED =
  'relative cursor-not-allowed border-dashed border-brown bg-cream text-brown shadow-none ' +
  'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan'
// Canvas `.num`: 44px badge (38px on mobile).
const NUM = 'flex size-11 flex-none items-center justify-center border-[3px] text-[22px] font-bold max-md:size-[38px]'
const NUM_DARK = 'border-ink bg-ink text-cream'
const NUM_LOCKED = 'border-dashed border-brown bg-cream text-brown'
const TITLE = 'min-w-0 text-[21px] font-bold leading-[1.2] [overflow-wrap:anywhere]'
// Canvas `.tip`: dark box under the locked card with an arrow. Hidden (display:none) until hover, keyboard focus or a tap
// toggles it open; the text stays referenced by aria-describedby, which screen readers read even from a hidden node.
const TIP =
  'absolute left-4 right-4 top-[calc(100%+14px)] z-[5] border-[3px] border-ink bg-ink px-3.5 py-2.5 text-left text-sm font-medium leading-[1.35] text-paper ' +
  'shadow-[4px_4px_0_#B58863] before:absolute before:-top-[11px] before:left-[22px] before:border-8 before:border-transparent before:border-t-0 before:border-b-ink before:content-[""]'

interface LockedCardProps {
  tipId: string
  titleId: string
  tip?: string
  className: string
  dataTour?: string
  children: ReactNode
}

// Locked card (canvas `.mc.lk`): focusable; the reason tip shows on hover, focus-visible or when toggled open
// by a tap/click (second tap, Escape or blur closes it).
function LockedCard({ tipId, titleId, tip, className, dataTour, children }: LockedCardProps) {
  const [open, setOpen] = useState(false)
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      tabIndex={0}
      aria-disabled="true"
      aria-describedby={tip ? tipId : undefined}
      data-tour={dataTour}
      className={`group ${className}`}
      onClick={() => setOpen((o) => !o)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
    >
      {children}
      {tip && (
        <span
          id={tipId}
          role="tooltip"
          data-open={open}
          className={`${TIP} ${open ? 'block' : 'hidden group-hover:block group-focus-visible:block'}`}
        >
          {tip}
        </span>
      )}
    </div>
  )
}

export function ModuleMap({ lang, modules, progress, onOpen, onExam }: Props) {
  const done = modules.filter((m) => progress.completed.includes(m.id)).length
  const remaining = modules.length - done
  const examLocked = modules.length === 0 || remaining > 0
  const label = t(lang, 'modulesProgressLabel', { done, total: modules.length })
  const examTitle = <h2 id="exam-title" className="m-0 text-[21px] font-bold [overflow-wrap:anywhere]">{t(lang, 'examCardTitle')}</h2>
  const examText = <p className="m-0 text-[15px] leading-[1.4] max-md:hidden">{t(lang, 'examCardText')}</p>
  const examResult = progress.examResult && (
    <p className="m-0 font-bold">
      {progress.examResult.percent} % — {t(lang, progress.examResult.passed ? 'examPassed' : 'examFailed')}
    </p>
  )
  const nextIndex = modules.findIndex((m) => !progress.completed.includes(m.id) && !isLocked(modules, progress.completed, m.id))
  return (
    <section className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-4 py-[18px] md:gap-7 md:px-12 md:pb-[120px] md:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4 md:gap-6">
        <div>
          <div className="text-[13px] font-bold uppercase tracking-[0.08em] max-md:hidden">{t(lang, 'modulesEyebrow')}</div>
          <h1 className="m-0 text-[34px] font-bold leading-[1.05] text-ink md:mt-1.5 md:text-5xl">
            <span className="block text-[15px] font-medium leading-normal md:inline md:text-[length:inherit] md:font-[inherit] md:leading-[inherit]">
              {t(lang, 'modulesGreeting')}
              <span className="max-md:hidden">,</span>
            </span>{' '}
            <span className="[overflow-wrap:anywhere]">{progress.name}</span>
          </h1>
        </div>
        <div data-testid="progress-wrap" className="w-full md:max-w-[520px] md:flex-[1_1_360px]">
          <Card data-tour="progress-bar" className="flex flex-col gap-2.5 p-3.5 max-md:shadow-[4px_4px_0_#1A1512] md:gap-3 md:p-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-bold md:text-lg">{t(lang, 'modulesProgressTitle')}</span>
              <span className="text-sm md:hidden">{t(lang, 'modulesProgressShort', { done, total: modules.length })}</span>
              <span className="text-[15px] font-medium max-md:hidden">{label}</span>
            </div>
            <Segmented total={modules.length} filled={done} current={nextIndex >= 0 ? nextIndex : undefined} label={label} />
          </Card>
        </div>
      </div>
      <ol
        data-tour="module-map"
        className="m-0 grid min-w-0 list-none grid-cols-1 gap-3.5 p-0 md:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] md:gap-7"
      >
        {modules.map((m, index) => {
          const finished = progress.completed.includes(m.id)
          const locked = isLocked(modules, progress.completed, m.id)
          const next = index === nextIndex
          const lessons = t(lang, 'lessonsCount', { n: m.segments })
          const objectives = m.objectives.length > 0 && (
            <span className="text-[15px] leading-[1.4] max-md:hidden">{m.objectives.join(' · ')}</span>
          )
          return (
            <li key={m.id} className="relative min-w-0">
              {locked ? (
                <LockedCard tipId={`tip-${m.id}`} titleId={`title-${m.id}`} tip={t(lang, 'moduleLockedTip', { n: index })} className={`${MC} ${MC_LOCKED}`}>
                  <span className="flex items-center gap-3">
                    <span data-badge className={`${NUM} ${NUM_LOCKED}`}>
                      <IconLock />
                    </span>
                    <span className="flex-1" />
                    <Chip tone="lock" icon={<IconLock size={14} />}>
                      {t(lang, 'moduleLocked')}
                    </Chip>
                  </span>
                  <span id={`title-${m.id}`} className={TITLE}>{m.title}</span>
                  {objectives}
                  <span className="text-sm font-medium">{lessons}</span>
                </LockedCard>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpen(m.id)}
                  className={`${MC} ${MC_OPEN} ${next ? 'bg-tan' : 'bg-paper'}`}
                >
                  <span className="flex items-center gap-3">
                    <span data-badge className={`${NUM} ${finished || next ? NUM_DARK : 'border-ink bg-paper'}`}>
                      {finished ? <IconCheck /> : index + 1}
                    </span>
                    <span className="flex-1" />
                    {finished && (
                      <Chip tone="ok" icon={<IconCheck size={14} />}>
                        {t(lang, 'moduleDone')}
                      </Chip>
                    )}
                  </span>
                  <span className={TITLE}>{m.title}</span>
                  {objectives}
                  <span className="flex items-center justify-between text-sm font-medium">
                    <span>{lessons}</span>
                    {finished ? (
                      <span className="font-bold">{t(lang, 'moduleReview')}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        {t(lang, 'moduleStart')} <IconArrowRight />
                      </span>
                    )}
                  </span>
                </button>
              )}
            </li>
          )
        })}
        <li className="relative min-w-0">
          {examLocked ? (
            <LockedCard
              tipId="tip-exam"
              titleId="exam-title"
              tip={modules.length > 0 ? t(lang, 'examLockedTip', { n: modules.length }) : undefined}
              dataTour="exam-button"
              className={`${MC} ${MC_LOCKED}`}
            >
              <span className="flex items-center gap-3">
                <span className={`${NUM} ${NUM_LOCKED}`}>
                  <IconLock />
                </span>
                <span className="flex-1" />
                <Chip tone="lock" icon={<IconLock size={14} />}>
                  {t(lang, 'examLockedChip')}
                </Chip>
              </span>
              {examTitle}
              {examText}
              {examResult}
            </LockedCard>
          ) : (
            <div
              data-tour="exam-button"
              role="group"
              aria-labelledby="exam-title"
              className={`${MC} border-ink bg-paper shadow-[6px_6px_0_#1A1512] max-md:shadow-[4px_4px_0_#1A1512]`}
            >
              {examTitle}
              {examText}
              <div>
                <Button onClick={onExam}>{t(lang, 'examButton')}</Button>
              </div>
              {examResult}
            </div>
          )}
        </li>
      </ol>
    </section>
  )
}
