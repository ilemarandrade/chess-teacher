import type { Lang, ModuleInfo } from '../api/types'
import { t } from '../i18n'
import { isLocked } from '../app/unlock'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Chip } from '../ui/Chip'
import { Segmented } from '../ui/Segmented'
import type { Progress } from '../store/progress'

interface Props {
  lang: Lang
  modules: ModuleInfo[]
  progress: Progress
  onOpen: (moduleId: string) => void
  onExam: () => void
}

const CARD = 'flex flex-col gap-2 text-left w-full min-h-11'
// The open card is the <button> itself (a div inside a button is invalid), so it carries the Card look.
const OPEN_CARD =
  'cursor-pointer bg-paper border-[3px] border-ink shadow-card p-5 font-sans ' +
  'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan'

export function ModuleMap({ lang, modules, progress, onOpen, onExam }: Props) {
  const done = modules.filter((m) => progress.completed.includes(m.id)).length
  const remaining = modules.length - done
  const label = t(lang, 'modulesProgressLabel', { done, total: modules.length })
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4">
      <div data-tour="progress-bar" className="flex flex-col gap-2">
        <Segmented total={modules.length} filled={done} label={label} />
        <p className="text-sm font-bold text-ink">{label}</p>
      </div>
      <ol data-tour="module-map" className="m-0 flex list-none flex-col gap-4 p-0">
        {modules.map((m, index) => {
          const finished = progress.completed.includes(m.id)
          const locked = isLocked(modules, progress.completed, m.id)
          const body = (
            <>
              <span className="flex items-center justify-between gap-2">
                <span className="text-lg font-bold text-ink">{m.title}</span>
                {finished ? (
                  <Chip tone="ok">{t(lang, 'moduleDone')}</Chip>
                ) : locked ? (
                  <Chip tone="lock">
                    <span aria-hidden="true">🔒</span>
                    <span className="sr-only">{t(lang, 'moduleLocked')}</span>
                  </Chip>
                ) : (
                  <Chip tone="now">{t(lang, 'moduleStart')}</Chip>
                )}
              </span>
              {m.objectives.length > 0 && <span className="text-sm text-ink/80">{m.objectives.join(' · ')}</span>}
              <span className="text-xs font-bold uppercase text-ink/60">{t(lang, 'lessonsCount', { n: m.segments })}</span>
              {locked && <span className="text-sm text-ink/70">{t(lang, 'moduleLockedTip', { n: index })}</span>}
            </>
          )
          return (
            <li key={m.id}>
              {locked ? (
                <Card role="group" aria-disabled="true" className={`p-5 ${CARD} bg-cream/60 border-dashed shadow-none`}>
                  {body}
                </Card>
              ) : (
                <button type="button" onClick={() => onOpen(m.id)} className={`${CARD} ${OPEN_CARD}`}>
                  {body}
                  {finished && <span className="text-sm font-bold text-brown underline">{t(lang, 'moduleReview')}</span>}
                </button>
              )}
            </li>
          )
        })}
      </ol>
      <Card data-tour="exam-button" className="p-5 flex flex-col gap-3">
        <h2 className="m-0 text-xl font-bold text-ink">{t(lang, 'examCardTitle')}</h2>
        <p className="m-0 text-ink">{t(lang, 'examCardText')}</p>
        <div>
          <Button disabled={modules.length === 0 || remaining > 0} onClick={onExam}>
            {t(lang, 'examButton')}
          </Button>
        </div>
        {remaining > 0 && (
          <p className="m-0 text-sm text-ink/70">
            {remaining === 1 ? t(lang, 'examLockedOne') : t(lang, 'examLocked', { n: remaining })}
          </p>
        )}
        {progress.examResult && (
          <p className="m-0 font-bold text-ink">
            {progress.examResult.percent} % — {t(lang, progress.examResult.passed ? 'examPassed' : 'examFailed')}
          </p>
        )}
      </Card>
    </section>
  )
}
