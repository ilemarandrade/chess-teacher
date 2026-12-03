import { useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import type { Lang, ModuleInfo } from '../api/types'
import { Header } from '../components/Header'
import { detectLang, t } from '../i18n'
import { shouldAutoStart, startTour } from '../tour/useTour'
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
  const [progress, setProgress] = useState<Progress | null>(() => store.load())
  const [lang, setLang] = useState<Lang>(() => progress?.lang ?? detectLang(navigator.language))
  const [modules, setModules] = useState<ModuleInfo[] | null>(null)
  const voice = useMemo(createWebSpeechOutput, [])
  const input = useMemo(createWebSpeechInput, [])
  const [, refreshVoices] = useState(0) // browsers load their voices late: re-render when the list changes
  useEffect(() => voice.onVoicesChanged(() => refreshVoices((n) => n + 1)), [voice])
  useEffect(() => voice.setVoice(progress?.voiceName), [voice, progress?.voiceName])

  useEffect(() => {
    loadModules(lang).then(setModules).catch(() => setModules([]))
  }, [lang, loadModules])

  const update = (next: Progress) => {
    store.save(next)
    setProgress(next)
  }
  const startAccount = (name: string) => update({ name, lang, tourSeen: false, completed: [], segmentByModule: {} })
  const launchTour = () => progress && startTour({ lang, progress, onProgress: update, voice })
  // Auto-start once, on the map, the first time the user arrives.
  const toured = useRef(false)
  const onMap = pathname === '/modulos'
  useEffect(() => {
    if (progress && onMap && modules && modules.length > 0 && shouldAutoStart(progress) && !toured.current) {
      toured.current = true
      launchTour()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress?.name, onMap, modules?.length])

  const changeLang = (l: Lang) => {
    setLang(l)
    if (progress) update({ ...progress, lang: l, voiceName: undefined }) // voices belong to a language
  }
  const chooseVoice = (name: string | undefined) => progress && update({ ...progress, voiceName: name })
  const testVoice = () => {
    voice.stop()
    voice.speak(t(lang, 'voiceSample'), lang)
  }

  const context: ShellContext = { progress, lang, modules, update, startAccount, changeLang, voice, input }
  return (
    <main>
      <Header
        lang={lang}
        onLang={changeLang}
        langDisabled={pathname.startsWith('/leccion')}
        onHelp={progress ? launchTour : undefined}
        voices={progress ? voice.voices(lang) : []}
        voiceName={progress?.voiceName}
        onVoice={chooseVoice}
        onTestVoice={testVoice}
      />
      <Outlet context={context} />
    </main>
  )
}
