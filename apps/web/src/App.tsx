import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchModules } from './api/client'
import type { Lang, ModuleInfo } from './api/types'
import { Header } from './components/Header'
import { detectLang, t } from './i18n'
import { Lesson } from './lesson/Lesson'
import { Exam } from './screens/Exam'
import { ModuleMap } from './screens/ModuleMap'
import { Welcome } from './screens/Welcome'
import { shouldAutoStart, startTour } from './tour/useTour'
import { createLocalStorageStore, type Progress, type ProgressStore } from './store/progress'
import { createWebSpeechInput } from './voice/input'
import { createWebSpeechOutput } from './voice/output'

type Screen = 'map' | 'lesson' | 'exam'

interface Props {
  store?: ProgressStore
  loadModules?: (lang: Lang) => Promise<ModuleInfo[]>
}

// Top-level state: the saved Progress (or none → welcome) and which screen is open.
export default function App({ store = createLocalStorageStore(), loadModules = fetchModules }: Props) {
  const [progress, setProgress] = useState<Progress | null>(() => store.load())
  const [lang, setLang] = useState<Lang>(() => progress?.lang ?? detectLang(navigator.language))
  const [modules, setModules] = useState<ModuleInfo[]>([])
  const [screen, setScreen] = useState<Screen>('map')
  const [openModule, setOpenModule] = useState<string | null>(null)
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
  const launchTour = () => progress && startTour({ lang, progress, onProgress: update, voice })
  // Auto-start once, on the map, the first time the user arrives.
  const toured = useRef(false)
  useEffect(() => {
    if (progress && screen === 'map' && modules.length > 0 && shouldAutoStart(progress) && !toured.current) {
      toured.current = true
      launchTour()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress?.name, screen, modules.length])

  const changeLang = (l: Lang) => {
    setLang(l)
    if (progress) update({ ...progress, lang: l, voiceName: undefined }) // voices belong to a language
  }
  const chooseVoice = (name: string | undefined) => progress && update({ ...progress, voiceName: name })
  const testVoice = () => {
    voice.stop()
    voice.speak(t(lang, 'voiceSample'), lang)
  }

  return (
    <main>
      <Header
        lang={lang}
        onLang={changeLang}
        langDisabled={screen === 'lesson'}
        onHelp={progress ? launchTour : undefined}
        voices={progress ? voice.voices(lang) : []}
        voiceName={progress?.voiceName}
        onVoice={chooseVoice}
        onTestVoice={testVoice}
      />
      {!progress ? (
        <Welcome
          lang={lang}
          onStart={(name) => update({ name, lang, tourSeen: false, completed: [], segmentByModule: {} })}
        />
      ) : screen === 'map' ? (
        <ModuleMap
          lang={lang}
          modules={modules}
          progress={progress}
          onOpen={(id) => {
            setOpenModule(id)
            setScreen('lesson')
          }}
          onExam={() => setScreen('exam')}
        />
      ) : screen === 'lesson' && openModule ? (
        <Lesson
          key={openModule}
          lang={lang}
          name={progress.name}
          moduleId={openModule}
          title={modules.find((m) => m.id === openModule)?.title ?? ''}
          progress={progress}
          onProgress={update}
          onExit={() => setScreen('map')}
          voice={voice}
          input={input}
        />
      ) : (
        <Exam
          lang={lang}
          name={progress.name}
          progress={progress}
          onProgress={update}
          onDone={() => setScreen('map')}
          voice={voice}
        />
      )}
    </main>
  )
}
