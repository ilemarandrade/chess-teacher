import type { Lang, ModuleInfo } from '../api/types'
import { t } from '../i18n'
import type { Progress } from '../store/progress'

interface Props {
  lang: Lang
  modules: ModuleInfo[]
  progress: Progress
  onOpen: (moduleId: string) => void
  onExam: () => void
}

export function ModuleMap({ lang, modules, progress, onOpen, onExam }: Props) {
  const done = modules.filter((m) => progress.completed.includes(m.id)).length
  const remaining = modules.length - done
  return (
    <section className="card">
      <div data-tour="progress-bar">
        <progress value={done} max={modules.length} />
        <p>{t(lang, 'modulesDone', { done, total: modules.length })}</p>
      </div>
      <ol data-tour="module-map" className="modules">
        {modules.map((m, i) => {
          const finished = progress.completed.includes(m.id)
          // Modules unlock in order: the first is always open, the others once the previous one is completed.
          const locked = !finished && i > 0 && !progress.completed.includes(modules[i - 1].id)
          const started = m.id in progress.segmentByModule
          return (
            <li key={m.id}>
              <span>{m.title}</span>
              <small>{finished ? t(lang, 'moduleDone') : locked ? t(lang, 'moduleLocked') : started ? t(lang, 'moduleInProgress') : ''}</small>
              <button disabled={locked} onClick={() => onOpen(m.id)}>{t(lang, 'moduleOpen')}</button>
            </li>
          )
        })}
      </ol>
      <div data-tour="exam-button">
        <button disabled={remaining > 0} onClick={onExam}>
          {t(lang, 'examButton')}
        </button>
        {remaining > 0 && <p>{remaining === 1 ? t(lang, 'examLockedOne') : t(lang, 'examLocked', { n: remaining })}</p>}
        {progress.examResult && (
          <p>
            {progress.examResult.percent} % — {t(lang, progress.examResult.passed ? 'examPassed' : 'examFailed')}
          </p>
        )}
      </div>
    </section>
  )
}
