import { useEffect, useState } from 'react'
import { fetchModules } from './api/client'
import type { Lang, ModuleInfo } from './api/types'
import { Header } from './components/Header'
import { detectLang, t } from './i18n'
import { ModuleMap } from './screens/ModuleMap'
import { Welcome } from './screens/Welcome'
import { createLocalStorageStore, type Progress, type ProgressStore } from './store/progress'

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

  useEffect(() => {
    loadModules(lang).then(setModules).catch(() => setModules([]))
  }, [lang, loadModules])

  const update = (next: Progress) => {
    store.save(next)
    setProgress(next)
  }
  const changeLang = (l: Lang) => {
    setLang(l)
    if (progress) update({ ...progress, lang: l })
  }

  return (
    <main>
      <Header lang={lang} onLang={changeLang} />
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
      ) : (
        // Lesson and Exam screens are added in later tasks.
        <section className="card">
          <p>{openModule ?? ''}</p>
          <button onClick={() => setScreen('map')}>{t(lang, 'back')}</button>
        </section>
      )}
    </main>
  )
}
