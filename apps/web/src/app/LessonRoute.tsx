import { useNavigate, useParams } from 'react-router'
import type { Lang } from '../api/types'
import { CallScreen } from '../call/CallScreen'
import { useLiveCall, type CallDeps } from '../call/useLiveCall'
import { useShell } from './shellContext'

interface CallProps {
  lang: Lang
  name: string
  moduleId: string
  title: string
  callDeps?: CallDeps
  onExit(): void
}

function LessonCall({ lang, name, moduleId, title, callDeps, onExit }: CallProps) {
  const call = useLiveCall({ lang, name, moduleId }, callDeps)
  return <CallScreen lang={lang} title={title} call={call} onExit={onExit} />
}

/** `/leccion/:moduleId`: the guard has already checked the module exists and is unlocked. */
export function LessonRoute({ callDeps }: { callDeps?: CallDeps }) {
  const { progress, lang, modules } = useShell()
  const { moduleId = '' } = useParams()
  const navigate = useNavigate()
  if (!progress) return null
  return (
    <LessonCall
      key={moduleId}
      lang={lang}
      name={progress.name}
      moduleId={moduleId}
      title={modules?.find((m) => m.id === moduleId)?.title ?? ''}
      callDeps={callDeps}
      onExit={() => navigate('/modulos')}
    />
  )
}
