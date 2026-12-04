import type { BoardState } from '../live/types'

export type CallFailure = 'mic' | 'connection' | 'cut' | 'limit_daily' | 'limit_global' | 'cooldown'
export type CallEnd = 'finished' | 'off_topic_limit' | 'time_limit'

export interface CallState {
  phase: 'idle' | 'connecting' | 'in_call' | 'ended' | 'failed'
  /** While connecting: 1 mic permission, 2 token + connect, 3 waiting for the tutor. */
  step: 1 | 2 | 3
  board?: BoardState
  segment: number
  segmentCount: number
  /** 0..3, from the controller's `strike` events. */
  strikes: number
  secondsLeft: number
  /** Session length from the token, set when connected (elapsed = maxSeconds - secondsLeft). */
  maxSeconds: number
  muted: boolean
  caption?: { role: 'student' | 'tutor'; text: string }
  endReason?: CallEnd
  failure?: CallFailure
}

export type CallAction =
  | { type: 'start' }
  | { type: 'micGranted' }
  | { type: 'connected'; segmentCount: number; secondsLeft: number }
  | { type: 'tutorSpoke' }
  | { type: 'board'; board?: BoardState }
  | { type: 'segment'; index: number }
  | { type: 'strike'; count: number }
  | { type: 'tick'; secondsLeft: number }
  | { type: 'caption'; role: 'student' | 'tutor'; text: string }
  | { type: 'muted'; muted: boolean }
  | { type: 'closed'; reason: 'finished' | 'off_topic_limit' | 'time_limit' | 'hangup' | 'error' }
  | { type: 'failed'; failure: CallFailure }

const MAX_STRIKES = 3
const MAX_CAPTION_CHARS = 300

export const initialCallState: CallState = {
  phase: 'idle',
  step: 1,
  segment: 0,
  segmentCount: 0,
  strikes: 0,
  secondsLeft: 0,
  maxSeconds: 0,
  muted: false,
}

const live = (s: CallState) => s.phase === 'connecting' || s.phase === 'in_call'

/** Pure call state. Everything here comes from controller callbacks, never from model text. */
export function callReducer(s: CallState, a: CallAction): CallState {
  switch (a.type) {
    case 'start':
      return live(s) ? s : { ...initialCallState, phase: 'connecting', step: 1 }
    case 'micGranted':
      return s.phase === 'connecting' ? { ...s, step: 2 } : s
    case 'connected':
      return s.phase === 'connecting' ? { ...s, step: 3, segmentCount: a.segmentCount, secondsLeft: a.secondsLeft, maxSeconds: a.secondsLeft } : s
    case 'tutorSpoke':
      return s.phase === 'connecting' ? { ...s, phase: 'in_call' } : s
    case 'board':
      return { ...s, board: a.board }
    case 'segment':
      return { ...s, segment: a.index }
    case 'strike':
      return { ...s, strikes: Math.min(MAX_STRIKES, Math.max(0, a.count)) }
    case 'tick':
      return { ...s, secondsLeft: a.secondsLeft }
    case 'caption': {
      // Transcripts arrive in small chunks: keep appending while the same side is talking, keeping a bounded tail.
      const text = (s.caption?.role === a.role ? s.caption.text + a.text : a.text).slice(-MAX_CAPTION_CHARS)
      return { ...s, caption: { role: a.role, text } }
    }
    case 'muted':
      return { ...s, muted: a.muted }
    case 'closed':
      if (!live(s)) return s
      if (a.reason === 'error') return { ...s, phase: 'failed', failure: s.phase === 'connecting' ? 'connection' : 'cut' }
      if (a.reason === 'hangup') return { ...s, phase: 'ended', endReason: undefined }
      return { ...s, phase: 'ended', endReason: a.reason }
    case 'failed':
      return { ...s, phase: 'failed', failure: a.failure }
  }
}
