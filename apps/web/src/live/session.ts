import type { Lang } from '../api/types'
import { createController } from './controller'
import { createCostMeter, type Prices } from './cost'
import type { LiveTransport, TransportHandlers } from './transport'
import type { BoardState, PublicSegment, TraceEvent } from './types'

type Reason = Extract<TraceEvent, { type: 'closed' }>['reason']

export interface LiveSessionDeps {
  token: { token: string; model: string; segments: PublicSegment[]; maxSessionSeconds: number }
  lang: Lang
  sessionId: string
  prices: Prices
  now?: () => number
  createTransport(handlers: TransportHandlers): LiveTransport
  postTrace(sessionId: string, events: TraceEvent[]): Promise<void>
  player: { play(pcm: Int16Array): void; stopNow(): void }
  onBoard(b: BoardState | undefined): void
  onSegment(index: number): void
  onCaption(role: 'student' | 'tutor', text: string): void
  onClosed(reason: Reason): void
  /** Optional tap on every event (the experiment page shows strikes and keeps the metrics). */
  onEvent?(e: TraceEvent): void
}

const FLUSH_EVERY_TICKS = 3

/**
 * Wires the Gemini transport, the controller (all the rules), the cost meter and the trace
 * batches together. Everything outside the controller is plumbing.
 */
export function startLiveSession(deps: LiveSessionDeps): { hangUp(): void; sendAudio(pcm: Int16Array): void } {
  const now = deps.now ?? Date.now
  const startedAt = now()
  const meter = createCostMeter(deps.prices)
  const queue: TraceEvent[] = []
  let finished = false
  let ticks = 0
  let pendingText: { role: 'student' | 'tutor'; text: string } | undefined
  let studentSpokeAt = 0
  let awaitingFirstAudio = false

  const emit = (e: TraceEvent) => {
    queue.push(e)
    deps.onEvent?.(e)
  }
  const flush = () => {
    if (queue.length) void deps.postTrace(deps.sessionId, queue.splice(0))
  }
  // Gemini streams transcripts in small chunks: one event per turn reads better in a trace.
  const flushText = () => {
    if (pendingText) emit({ t: now(), type: 'transcript', ...pendingText })
    pendingText = undefined
  }

  const controller = createController({
    segments: deps.token.segments,
    lang: deps.lang,
    maxSeconds: deps.token.maxSessionSeconds,
    now,
    onEvent: emit,
    onBoard: deps.onBoard,
    onSegment: deps.onSegment,
    onClose: (reason) => finish(reason),
  })

  function finish(reason: Reason) {
    if (finished) return
    finished = true
    clearInterval(timer)
    flushText()
    emit({ t: now(), type: 'usage', ...meter.summary((now() - startedAt) / 1000) })
    emit({ t: now(), type: 'closed', reason })
    flush()
    transport.close()
    deps.onClosed(reason)
  }

  const transport = deps.createTransport({
    onAudio(pcm) {
      if (finished) return
      if (awaitingFirstAudio) {
        emit({ t: now(), type: 'latency', ms: now() - studentSpokeAt })
        awaitingFirstAudio = false
      }
      deps.player.play(pcm)
    },
    onToolCall(id, name, args) {
      if (finished) return
      flushText() // keep the trace in the order things happened
      const result = controller.handleToolCall(name, args)
      transport.sendToolResponse(id, name, result)
    },
    onTranscript(role, text) {
      if (finished) return
      if (pendingText && pendingText.role !== role) flushText()
      pendingText = { role, text: (pendingText?.text ?? '') + text }
      if (role === 'student') {
        studentSpokeAt = now()
        awaitingFirstAudio = true
      }
      deps.onCaption(role, text)
    },
    onTurnComplete() {
      if (finished) return
      flushText()
      controller.onTurnComplete()
    },
    onInterrupted() {
      if (finished) return
      deps.player.stopNow()
      flushText()
      controller.onInterrupted()
    },
    onUsage: (u) => meter.add(u),
    onError: () => finish('error'),
  })

  const timer = setInterval(() => {
    controller.tick()
    if (++ticks % FLUSH_EVERY_TICKS === 0) flush()
  }, 1000)

  // The model waits for the student to speak, so open the call with a greeting turn.
  transport
    .connect()
    .then(() => {
      if (!finished) transport.sendText(deps.lang === 'es' ? 'Hola, ya estoy listo para la lección.' : 'Hi, I am ready for the lesson.')
    })
    .catch(() => finish('error'))

  return {
    hangUp: () => finish('hangup'),
    sendAudio: (pcm) => {
      if (!finished) transport.sendAudio(pcm)
    },
  }
}
