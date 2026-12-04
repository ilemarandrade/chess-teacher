import type { Lang } from '../api/types'
import type { Progress } from '../store/progress'

export interface TourStep {
  /** value of the `data-tour` attribute of the element to highlight */
  target: string
  title: string
  body: string
  /** side effects when the step is shown */
  onEnter?: ('requestMic' | 'testVoice')[]
}

const STEPS: Record<Lang, TourStep[]> = {
  es: [
    { target: 'module-map', title: 'Los módulos', body: 'El curso tiene cinco módulos cortos. Abre uno para empezar la clase.' },
    { target: 'progress-bar', title: 'Tu avance', body: 'Aquí ves cuántos módulos llevas y cuántos te faltan.' },
    { target: 'lesson-controls', title: 'Controles de la clase', body: 'Dentro de una clase puedes interrumpir, repetir o volver al mapa cuando quieras.' },
    { target: 'talk-button', title: 'Habla con el profesor', body: 'Pulsa este botón para hablar: puedes preguntar o pedir que repita. Ahora te pedimos permiso para usar el micrófono y probamos la voz.', onEnter: ['requestMic', 'testVoice'] },
    { target: 'board', title: 'El tablero', body: 'Cuando el profesor explique una jugada, la verás moverse aquí.' },
    { target: 'exam-button', title: 'La prueba', body: 'Se activa al completar los cinco módulos y te dará una nota al final.' },
  ],
  en: [
    { target: 'module-map', title: 'The modules', body: 'The course has five short modules. Open one to start the lesson.' },
    { target: 'progress-bar', title: 'Your progress', body: 'Here you see how many modules you have done and how many are left.' },
    { target: 'lesson-controls', title: 'Lesson controls', body: 'Inside a lesson you can interrupt, repeat or go back to the map at any time.' },
    { target: 'talk-button', title: 'Talk to the teacher', body: 'Press this button to speak: you can ask a question or ask to repeat. We will now ask for microphone permission and test the voice.', onEnter: ['requestMic', 'testVoice'] },
    { target: 'board', title: 'The board', body: 'When the teacher explains a move, you will see it played here.' },
    { target: 'exam-button', title: 'The exam', body: 'It unlocks when you complete all five modules and gives you a score at the end.' },
  ],
}

export const tourSteps = (lang: Lang): TourStep[] => STEPS[lang]
export const tourLabels = (lang: Lang) =>
  lang === 'es' ? { next: 'Siguiente', prev: 'Anterior', done: 'Entendido' } : { next: 'Next', prev: 'Back', done: 'Got it' }
export const testPhrase = (lang: Lang) => (lang === 'es' ? 'Hola, así sonará tu profesor de ajedrez.' : 'Hello, this is how your chess teacher will sound.')

export const shouldAutoStart = (progress: Progress) => !progress.tourSeen

/** Asks for microphone permission (so the browser prompt appears during the tour). Never throws. */
export async function requestMic(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((track) => track.stop()) // only the permission is needed
    return true
  } catch {
    return false
  }
}
