// Mirrors of the API shapes (apps/api/src/live/config.ts and trace-sink.ts), like api/types.ts.
export interface PublicSegment {
  index: number
  board?: { fen: string; moves: string[] }
}

export interface BoardState {
  fen: string
  moves: string[]
  applied: number
}

export type TraceEvent = { t: number } & (
  | { type: 'transcript'; role: 'student' | 'tutor'; text: string }
  | { type: 'tool_call'; name: string; args: Record<string, unknown>; result: { ok: boolean; message: string } }
  | { type: 'strike'; count: number }
  | { type: 'closed'; reason: 'finished' | 'off_topic_limit' | 'time_limit' | 'hangup' | 'error' }
  | { type: 'usage'; inputTokens: number; outputTokens: number; seconds: number; costUsd: number }
  | { type: 'latency'; ms: number }
)

export type ToolName = 'move' | 'next_segment' | 'off_topic' | 'finish_module'
export interface ToolResult {
  ok: boolean
  message: string
}
export type CloseReason = 'finished' | 'off_topic_limit' | 'time_limit'

export interface LiveTokenResponse {
  token: string
  expiresAt: string
  model: string
  apiVersion: string
  maxSessionSeconds: number
  segments: PublicSegment[]
}
