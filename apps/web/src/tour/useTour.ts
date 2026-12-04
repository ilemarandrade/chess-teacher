import { driver } from 'driver.js'
import 'driver.js/dist/driver.css'
import type { Lang } from '../api/types'
import type { Progress } from '../store/progress'
import type { VoiceOutput } from '../voice/output'
import { requestMic, shouldAutoStart, testPhrase, tourLabels, tourSteps } from './steps'

interface Options {
  lang: Lang
  progress: Progress
  onProgress: (p: Progress) => void
  voice: VoiceOutput
}

// Starts the guided tour. Steps whose element is not on screen (e.g. the board
// while on the map) are shown as a centered popover. Finishing or closing the
// tour marks it as seen so it only auto-starts once.
export function startTour({ lang, progress, onProgress, voice }: Options) {
  const labels = tourLabels(lang)
  const tour = driver({
    showProgress: true,
    nextBtnText: labels.next,
    prevBtnText: labels.prev,
    doneBtnText: labels.done,
    steps: tourSteps(lang).map((s) => ({
      element: document.querySelector(`[data-tour="${s.target}"]`) ?? undefined,
      popover: { title: s.title, description: s.body },
      onHighlightStarted: () => {
        if (s.onEnter?.includes('requestMic')) void requestMic()
        if (s.onEnter?.includes('testVoice') && voice.isSupported()) voice.speak(testPhrase(lang), lang)
      },
    })),
    onDestroyed: () => {
      voice.stop()
      onProgress({ ...progress, tourSeen: true })
    },
  })
  tour.drive()
}

export { shouldAutoStart }
