import { useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import type { Lang, ModuleInfo } from '../api/types'
import { Header } from '../ui/Header'
import { detectLang } from '../i18n'
import type { Progress, ProgressStore } from '../store/progress'
import { createWebSpeechInput } from '../voice/input'
import { createWebSpeechOutput } from '../voice/output'
import type { ShellContext } from './shellContext'

interface Props {
  store: ProgressStore
  loadModules: (lang: Lang) => Promise<ModuleInfo[]>
}

// Owns the app-wide state (progress, language, modules, voice) and the header; screens render in the Outlet.
export function AppShell({ store, loadModules }: Props) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [progress, setProgress] = useState<Progress | null>(() => store.load())
  const [lang, setLang] = useState<Lang>(() => progress?.lang ?? detectLang(navigator.language))
  const [modules, setModules] = useState<ModuleInfo[] | null>(null)
  const [modulesError, setModulesError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const voice = useMemo(createWebSpeechOutput, [])
  const input = useMemo(createWebSpeechInput, [])
  const [, refreshVoices] = useState(0) // browsers load their voices late: re-render when the list changes
  useEffect(() => voice.onVoicesChanged(() => refreshVoices((n) => n + 1)), [voice])
  useEffect(() => voice.setVoice(progress?.voiceName), [voice, progress?.voiceName])

  useEffect(() => {
    loadModules(lang)
      .then(setModules)
      .catch(() => {
        setModules(null)
        setModulesError(true)
      })
  }, [lang, loadModules, reloadKey])
  const reloadModules = () => {
    setModulesError(false)
    setReloadKey((n) => n + 1)
  }

  const update = (next: Progress) => {
    store.save(next)
    setProgress(next)
  }
  const startAccount = (name: string) => {
    const created: Progress = { name, lang, tourSeen: false, completed: [], segmentByModule: {} }
    update(created)
    return created
  }
  const changeLang = (l: Lang) => {
    setLang(l)
    if (progress) update({ ...progress, lang: l, voiceName: undefined }) // voices belong to a language
  }

  const context: ShellContext = { progress, lang, modules, modulesError, reloadModules, update, startAccount, changeLang, voice, input }
  return (
    <main className={`min-h-screen bg-[#F0D9B5] text-ink${pathname === '/' || pathname === '/tour' ? ' flex flex-col' : ''}`}>
      <Header
        lang={lang}
        onLang={changeLang}
        langDisabled={pathname.startsWith('/leccion')}
        // Help leaves the screen, which would silently hang up a live call.
        onHelp={progress && !pathname.startsWith('/leccion') ? () => navigate('/tour') : undefined}
      />
      <Outlet context={context} />
    </main>
  )
}
