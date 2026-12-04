// Mirrors the API contract (apps/api/src/lesson/graph.ts and routes/exam.ts).
export type Lang = 'es' | 'en'
export type Phase = 'greet' | 'narrate' | 'await_clear' | 'await_close' | 'interrupt' | 'complete'

export interface LessonRequest {
  lang: Lang
  name: string
  moduleId: string
  segmentIdx: number
  phase: Exclude<Phase, 'complete'>
  userText?: string
  /** Only with phase 'interrupt': which request was cut off, so the lesson resumes there. */
  resume?: 'greet' | 'narrate'
  /** What the tutor just said, so a re-explanation uses different words. */
  previous?: string
}

export type LessonEvent =
  | { type: 'text'; delta: string }
  | { type: 'board'; fen: string; moves: { san: string; say?: string }[] }
  | { type: 'action'; action: 'replay' }
  | { type: 'error'; message: string }
  | { type: 'done'; segmentIdx: number; phase: Phase }

export interface ModuleInfo {
  id: string
  title: string
  segments: number
  objectives: string[]
}
export interface ExamQuestionPublic {
  id: string
  moduleId: string
  prompt: string
  options: string[]
}
export interface GradeResult {
  correct: number
  total: number
  percent: number
  passed: boolean
  results: { id: string; correct: boolean }[]
}
