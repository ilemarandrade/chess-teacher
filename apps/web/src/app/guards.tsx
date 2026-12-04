import { Navigate, Outlet, useParams } from 'react-router'
import { t } from '../i18n'
import { ModulesError } from './ModulesError'
import { useShell } from './shellContext'
import { allCompleted, isLocked } from './unlock'

export function RequireProgress() {
  const shell = useShell()
  return shell.progress ? <Outlet context={shell} /> : <Navigate to="/" replace />
}

export function RequireUnlocked() {
  const shell = useShell()
  const { moduleId = '' } = useParams()
  if (shell.modulesError) return <ModulesError />
  if (!shell.modules) return <p>{t(shell.lang, 'loading')}</p>
  if (isLocked(shell.modules, shell.progress?.completed ?? [], moduleId)) return <Navigate to="/modulos" replace />
  return <Outlet context={shell} />
}

export function RequireExamOpen() {
  const shell = useShell()
  if (shell.modulesError) return <ModulesError />
  if (!shell.modules) return <p>{t(shell.lang, 'loading')}</p>
  if (!allCompleted(shell.modules, shell.progress?.completed ?? [])) return <Navigate to="/modulos" replace />
  return <Outlet context={shell} />
}
