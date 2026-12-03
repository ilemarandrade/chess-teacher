import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { Lang } from '../api/types'
import { CallScreen } from '../call/CallScreen'
import { useLiveCall, type CallDeps } from '../call/useLiveCall'
import { completeModule, type Progress } from '../store/progress'
import { useShell } from './shellContext'

interface CallProps {
  lang: Lang
  name: string
  moduleId: string
  title: string
  callDeps?: CallDeps
  moduleNumber: number
  nextModuleId?: string
  progress: Progress
  update(next: Progress): void
  onNext(): void
  onExit(): void
}

function LessonCall({ lang, name, moduleId, title, callDeps, moduleNumber, nextModuleId, progress, update, onNext, onExit }: CallProps) {
  const call = useLiveCall({ lang, name, moduleId }, callDeps)
  const finished = call.state.endReason === 'finished'
  // Only a finished lesson completes the module; the effect runs once per finished call.
  useEffect(() => {
    if (finished) update(completeModule(progress, moduleId))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- progress changes right after this update; it must not re-run
  }, [finished])
  return (
    <CallScreen
      lang={lang}
      title={title}
      call={call}
      moduleNumber={moduleNumber}
      hasNext={nextModuleId !== undefined}
      onNext={onNext}
      onExit={onExit}
    />
  )
}

/** `/leccion/:moduleId`: the guard has already checked the module exists and is unlocked. */
export function LessonRoute({ callDeps }: { callDeps?: CallDeps }) {
  const { progress, lang, modules, update } = useShell()
  const { moduleId = '' } = useParams()
  const navigate = useNavigate()
  if (!progress) return null
  const index = modules?.findIndex((m) => m.id === moduleId) ?? -1
  const nextModuleId = index >= 0 ? modules?.[index + 1]?.id : undefined
  return (
    <LessonCall
      key={moduleId}
      lang={lang}
      name={progress.name}
      moduleId={moduleId}
      title={modules?.find((m) => m.id === moduleId)?.title ?? ''}
      callDeps={callDeps}
      moduleNumber={index + 1}
      nextModuleId={nextModuleId}
      progress={progress}
      update={update}
      onNext={() => navigate(nextModuleId ? `/leccion/${nextModuleId}` : '/modulos')}
      onExit={() => navigate('/modulos')}
    />
  )
}
