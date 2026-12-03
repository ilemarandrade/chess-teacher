import { useState } from 'react'
import { createBrowserRouter, createMemoryRouter, Navigate, useNavigate, type RouteObject } from 'react-router'
import type { Lang, ModuleInfo } from '../api/types'
import { t } from '../i18n'
import type { CallDeps } from '../call/useLiveCall'
import { Exam } from '../screens/Exam'
import { ModuleMap } from '../screens/ModuleMap'
import { Welcome } from '../screens/Welcome'
import type { ProgressStore } from '../store/progress'
import type { startLevelMeter } from '../tour/levelMeter'
import { TourScreen } from '../tour/TourScreen'
import { AppShell } from './AppShell'
import { LessonRoute } from './LessonRoute'
import { ModulesError } from './ModulesError'
import { useShell } from './shellContext'
import { RequireExamOpen, RequireProgress, RequireUnlocked } from './guards'

export interface AppDeps {
  store: ProgressStore
  loadModules(lang: Lang): Promise<ModuleInfo[]>
  /** Fakes for the live call (tests); the real implementations by default. */
  callDeps?: CallDeps
  /** Fake microphone level meter for the tour (tests). */
  startMeter?: typeof startLevelMeter
}

function WelcomeRoute() {
  const { progress, lang, startAccount } = useShell()
  const navigate = useNavigate()
  // Decided once, at mount: creating the account here must not trigger a second redirect.
  const [hadProgress] = useState(() => progress !== null)
  if (hadProgress) return <Navigate to="/modulos" replace />
  return (
    <Welcome
      lang={lang}
      onStart={(name) => {
        const created = startAccount(name)
        // replace: Back must not return to `/`
        navigate(created.tourSeen ? '/modulos' : '/tour', { replace: true })
      }}
    />
  )
}

function TourRoute({ startMeter }: { startMeter?: typeof startLevelMeter }) {
  const { progress, lang, update } = useShell()
  const navigate = useNavigate()
  if (!progress) return null
  return <TourScreen lang={lang} progress={progress} update={update} onDone={() => navigate('/modulos')} startMeter={startMeter} />
}

function MapRoute() {
  const { progress, lang, modules, modulesError } = useShell()
  const navigate = useNavigate()
  if (!progress) return null
  if (modulesError) return <ModulesError />
  if (!modules) return <p>{t(lang, 'loading')}</p>
  return (
    <ModuleMap
      lang={lang}
      modules={modules}
      progress={progress}
      onOpen={(id) => navigate(`/leccion/${id}`)}
      onExam={() => navigate('/prueba')}
    />
  )
}

function ExamRoute() {
  const { progress, lang, update, voice } = useShell()
  const navigate = useNavigate()
  if (!progress) return null
  return (
    <Exam
      lang={lang}
      name={progress.name}
      progress={progress}
      onProgress={update}
      onDone={() => navigate('/modulos')}
      voice={voice}
    />
  )
}

export function createAppRouter(deps: AppDeps, initialEntries?: string[]) {
  const routes: RouteObject[] = [
    {
      element: <AppShell store={deps.store} loadModules={deps.loadModules} />,
      children: [
        { path: '/', element: <WelcomeRoute /> },
        {
          element: <RequireProgress />,
          children: [
            { path: '/tour', element: <TourRoute startMeter={deps.startMeter} /> },
            { path: '/modulos', element: <MapRoute /> },
            {
              path: '/leccion/:moduleId',
              element: <RequireUnlocked />,
              children: [{ index: true, element: <LessonRoute callDeps={deps.callDeps} /> }],
            },
            { path: '/prueba', element: <RequireExamOpen />, children: [{ index: true, element: <ExamRoute /> }] },
          ],
        },
        { path: '*', element: <Navigate to="/" replace /> },
      ],
    },
  ]
  return initialEntries ? createMemoryRouter(routes, { initialEntries }) : createBrowserRouter(routes)
}
