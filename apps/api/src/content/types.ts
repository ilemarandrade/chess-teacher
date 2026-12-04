export type Lang = 'es' | 'en'

/** One move of a board demo, with the sentence the tutor says while it is played. */
export interface BoardStep {
  san: string
  say?: string
}

export interface Segment {
  text: string
  /** Optional demo for the 2D board. Comes ONLY from the .md file, never from the LLM. */
  board?: { fen: string; moves: BoardStep[] }
}

export interface Module {
  id: string
  title: string
  objectives: string[]
  segments: Segment[]
}

export interface ExamQuestion {
  id: string
  moduleId: string
  prompt: string
  options: string[]
  /** Index into `options`. Never sent to the browser. */
  answer: number
}
