import { RunTree } from 'langsmith/run_trees'

// Events the browser reports about a live session. Text only: audio is never sent or stored.
export type TraceEvent = { t: number } & (
  | { type: 'transcript'; role: 'student' | 'tutor'; text: string }
  | { type: 'tool_call'; name: string; args: Record<string, unknown>; result: { ok: boolean; message: string } }
  | { type: 'strike'; count: number }
  | { type: 'closed'; reason: 'finished' | 'off_topic_limit' | 'time_limit' | 'hangup' | 'error' }
  | { type: 'usage'; inputTokens: number; outputTokens: number; seconds: number; costUsd: number }
  | { type: 'latency'; ms: number }
)

export interface TraceSink {
  record(sessionId: string, events: TraceEvent[]): Promise<void>
}

const PROJECT = () => process.env.LANGSMITH_PROJECT ?? 'chess-teacher'

/**
 * One LangSmith run per session; every event becomes a child run so the transcript, the tool
 * calls and the cost can be read in order. Does nothing unless LANGSMITH_TRACING=true, and a
 * tracing failure must never break a lesson, so every error is swallowed.
 */
export function createLangSmithSink(): TraceSink {
  const roots = new Map<string, RunTree>()
  return {
    async record(sessionId, events) {
      if (process.env.LANGSMITH_TRACING !== 'true') return
      try {
        let root = roots.get(sessionId)
        if (!root) {
          root = new RunTree({
            name: 'live-lesson',
            run_type: 'chain',
            inputs: { sessionId },
            project_name: PROJECT(),
          })
          await root.postRun()
          roots.set(sessionId, root)
        }
        for (const e of events) {
          const child = root.createChild({
            name: e.type === 'tool_call' ? `tool:${e.name}` : e.type,
            run_type: e.type === 'tool_call' ? 'tool' : 'chain',
            inputs: { ...e },
          })
          await child.postRun()
          await child.end({ ok: true })
          await child.patchRun()
          if (e.type === 'closed') {
            await root.end({ reason: e.reason })
            await root.patchRun()
            roots.delete(sessionId)
          }
        }
      } catch (err) {
        console.error('langsmith trace failed', err instanceof Error ? err.message : err)
      }
    },
  }
}
