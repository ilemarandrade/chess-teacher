import type { Lang } from '../api/types'
import { offTopicMessage } from './copy'
import type { BoardState, CloseReason, PublicSegment, ToolResult, TraceEvent } from './types'

export interface ControllerOptions {
  segments: PublicSegment[]
  lang: Lang
  maxSeconds: number
  maxStrikes?: number
  now?: () => number
  onEvent(e: TraceEvent): void
  onBoard(b: BoardState | undefined): void
  onSegment(index: number): void
  onClose(reason: CloseReason): void
}

export interface Controller {
  handleToolCall(name: string, args: Record<string, unknown>): ToolResult
  onTurnComplete(): void
  onInterrupted(): void
  tick(): void
  readonly state: { segment: number; applied: number; strikes: number; closed: boolean }
}

const ok = (message: string): ToolResult => ({ ok: true, message })
const fail = (message: string): ToolResult => ({ ok: false, message })
// The model may write the move with or without check/mate marks.
const bare = (san: string) => san.replace(/[+#]/g, '')

/**
 * The program, not the model, decides what happens on the board and when the call ends:
 * it validates every tool call, counts strikes and enforces the time limit. The call only
 * closes on the next turn complete so the tutor can finish saying goodbye.
 */
export function createController(opts: ControllerOptions): Controller {
  const now = opts.now ?? Date.now
  const maxStrikes = opts.maxStrikes ?? 3
  const startedAt = now()
  const state = { segment: 0, applied: 0, strikes: 0, closed: false }
  let pendingClose: CloseReason | undefined

  const demo = () => opts.segments[state.segment]?.board
  const demoDone = () => !demo() || state.applied >= demo()!.moves.length
  const isLast = () => state.segment >= opts.segments.length - 1

  const report = () => {
    const b = demo()
    opts.onBoard(b ? { fen: b.fen, moves: b.moves, applied: state.applied } : undefined)
    opts.onSegment(state.segment)
  }

  const close = (reason: CloseReason) => {
    if (state.closed) return
    state.closed = true
    opts.onClose(reason)
  }

  function run(name: string, args: Record<string, unknown>): ToolResult {
    switch (name) {
      case 'move': {
        const board = demo()
        if (!board) return fail('There is no board demo in this segment.')
        if (typeof args.san !== 'string') return fail('Missing move.')
        if (state.applied >= board.moves.length) return fail('This demo is already finished.')
        const expected = board.moves[state.applied]
        if (bare(args.san) === bare(expected)) {
          state.applied++
          opts.onBoard({ fen: board.fen, moves: board.moves, applied: state.applied })
          return ok('Move played.')
        }
        if (state.applied > 0 && bare(args.san) === bare(board.moves[state.applied - 1])) {
          return fail(`${board.moves[state.applied - 1]} was already played. The next move is ${expected}.`)
        }
        return fail(`Wrong move. The next move is ${expected}.`)
      }
      case 'next_segment': {
        if (isLast()) return fail('This is the last segment. Call finish_module instead.')
        if (!demoDone()) return fail(`The demo is not finished. The next move is ${demo()!.moves[state.applied]}.`)
        state.segment++
        state.applied = 0
        report()
        return ok('Moved to the next segment.')
      }
      case 'finish_module': {
        if (!isLast() || !demoDone()) return fail('The lesson is not finished yet.')
        pendingClose ??= 'finished'
        return ok('Module finished. Say a warm goodbye.')
      }
      case 'off_topic': {
        if (state.strikes < maxStrikes) {
          state.strikes++
          opts.onEvent({ t: now(), type: 'strike', count: state.strikes })
        }
        if (state.strikes >= maxStrikes) pendingClose = 'off_topic_limit'
        return ok(offTopicMessage(state.strikes, opts.lang))
      }
      default:
        return fail(`Unknown tool ${name}.`)
    }
  }

  report()

  return {
    handleToolCall(name, args) {
      if (state.closed) return fail('The call is closed.')
      const result = run(name, args)
      opts.onEvent({ t: now(), type: 'tool_call', name, args, result })
      return result
    },
    onTurnComplete() {
      if (pendingClose) close(pendingClose)
    },
    onInterrupted() {
      // The student spoke over the tutor: nothing to undo. Applied moves stay applied.
    },
    tick() {
      if (now() - startedAt >= opts.maxSeconds * 1000) close('time_limit')
    },
    get state() {
      return state
    },
  }
}
