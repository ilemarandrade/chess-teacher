import { createBrowserRouter, createMemoryRouter, Navigate, useNavigate, useParams, type RouteObject } from 'react-router'
import type { Lang, ModuleInfo } from '../api/types'
import { t } from '../i18n'
import { Lesson } from '../lesson/Lesson'
import { Exam } from '../screens/Exam'
import { ModuleMap } from '../screens/ModuleMap'
import { Welcome } from '../screens/Welcome'
import type { ProgressStore } from '../store/progress'
import { AppShell } from './AppShell'
import { useShell } from './shellContext'
import { RequireExamOpen, RequireProgress, RequireUnlocked } from './guards'

export interface AppDeps {
  store: ProgressStore
  loadModules(lang: Lang): Promise<ModuleInfo[]>
}

function WelcomeRoute() {
  const { progress, lang, startAccount } = useShell()
  const navigate = useNavigate()
  if (progress) return <Navigate to="/modulos" replace />
  return (
    <Welcome
      lang={lang}
      onStart={(name) => {
        startAccount(name)
        navigate('/modulos')
      }}
    />
  )
}

function MapRoute() {
  const { progress, lang, modules } = useShell()
  const navigate = useNavigate()
  if (!progress) return null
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

function LessonRoute() {
  const { progress, lang, modules, update, voice, input } = useShell()
  const { moduleId = '' } = useParams()
  const navigate = useNavigate()
  if (!progress) return null
  return (
    <Lesson
      key={moduleId}
      lang={lang}
      name={progress.name}
      moduleId={moduleId}
      title={modules?.find((m) => m.id === moduleId)?.title ?? ''}
      progress={progress}
      onProgress={update}
      onExit={() => navigate('/modulos')}
      voice={voice}
      input={input}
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
            { path: '/modulos', element: <MapRoute /> },
            {
              path: '/leccion/:moduleId',
              element: <RequireUnlocked />,
              children: [{ index: true, element: <LessonRoute /> }],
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
