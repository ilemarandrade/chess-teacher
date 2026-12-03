export type Lang = 'es' | 'en'

export interface Segment {
  text: string
  /** Optional demo for the 2D board. Comes ONLY from the .md file, never from the LLM. */
  board?: { fen: string; moves: string[] }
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
