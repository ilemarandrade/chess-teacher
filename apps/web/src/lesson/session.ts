import type { Lang, LessonEvent, LessonRequest, Phase } from '../api/types'

// Pure logic of the lesson on the client. The server decides where the lesson
// goes next ({segmentIdx, phase} in the `done` event); this file just keeps
// that position plus what is being shown/spoken.
export interface LessonState {
  moduleId: string
  segmentIdx: number
  phase: Phase
  /** Everything said since the last narration started; used to replay on "repeat". */
  lastNarration: string
  board?: { fen: string; moves: string[] }
  error?: string
}

export const initialState = (moduleId: string, segmentIdx = 0, phase: Phase = 'greet'): LessonState => ({
  moduleId,
  segmentIdx,
  phase,
  lastNarration: '',
})

/** Call right before sending a request. A new narration starts clean; other requests keep the text so "repeat" can replay it. */
export function beginRequest(state: LessonState, phase: Phase): LessonState {
  return { ...state, error: undefined, ...(phase === 'narrate' ? { lastNarration: '', board: undefined } : {}) }
}

export function applyEvent(state: LessonState, e: LessonEvent): LessonState {
  switch (e.type) {
    case 'text': return { ...state, lastNarration: state.lastNarration + e.delta }
    case 'board': return { ...state, board: { fen: e.fen, moves: e.moves.map((m) => m.san) } }
    case 'error': return { ...state, error: e.message }
    case 'done': return { ...state, segmentIdx: e.segmentIdx, phase: e.phase }
    default: return state // 'action' (replay) is handled by the screen
  }
}

export function buildRequest(
  state: LessonState,
  ctx: { lang: Lang; name: string },
  userText?: string,
): LessonRequest {
  return {
    lang: ctx.lang,
    name: ctx.name,
    moduleId: state.moduleId,
    segmentIdx: state.segmentIdx,
    phase: state.phase as LessonRequest['phase'],
    ...(userText !== undefined ? { userText } : {}),
    // A re-explanation must not reuse the words of what was just said (the server caps it at 1500).
    ...(state.phase === 'await_clear' && state.lastNarration ? { previous: state.lastNarration.slice(-1500) } : {}),
  }
}

/** Understands a spoken answer to "resume or start over?" without calling the LLM. */
export function resumeChoice(text: string): 'resume' | 'restart' | null {
  if (/retom|continu|sigue|resume|continue|where/i.test(text)) return 'resume'
  if (/inicio|empez|desde cero|start|beginning|over/i.test(text)) return 'restart'
  return null
}
