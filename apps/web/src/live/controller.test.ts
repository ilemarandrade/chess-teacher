import { describe, expect, it, vi } from 'vitest'
import { createController } from './controller'
import type { PublicSegment, TraceEvent } from './types'

const segments: PublicSegment[] = [
  { index: 0 },
  { index: 1, board: { fen: 'fen1', moves: ['e4', 'Qxf7#'] } },
  { index: 2 },
]

function setup(over: { maxSeconds?: number; segments?: PublicSegment[] } = {}) {
  let t = 1_000
  const events: TraceEvent[] = []
  const onBoard = vi.fn()
  const onSegment = vi.fn()
  const onClose = vi.fn()
  const c = createController({
    segments: over.segments ?? segments,
    lang: 'en',
    maxSeconds: over.maxSeconds ?? 600,
    now: () => t,
    onEvent: (e) => events.push(e),
    onBoard,
    onSegment,
    onClose,
  })
  const goToDemo = () => c.handleToolCall('next_segment', {})
  return { c, events, onBoard, onSegment, onClose, advance: (ms: number) => void (t += ms), goToDemo }
}

describe('move', () => {
  it('accepts the next SAN, strips +/# and reports the board', () => {
    const { c, onBoard, goToDemo } = setup()
    goToDemo()
    expect(c.handleToolCall('move', { san: 'e4' }).ok).toBe(true)
    expect(onBoard).toHaveBeenLastCalledWith({ fen: 'fen1', moves: ['e4', 'Qxf7#'], applied: 1 })
    expect(c.handleToolCall('move', { san: 'Qxf7' }).ok).toBe(true) // expected Qxf7#
    expect(c.state.applied).toBe(2)
  })

  it('rejects another move and names the expected one', () => {
    const { c, goToDemo } = setup()
    goToDemo()
    const r = c.handleToolCall('move', { san: 'd4' })
    expect(r.ok).toBe(false)
    expect(r.message).toContain('e4')
    expect(c.state.applied).toBe(0)
  })

  it('is idempotent for an already applied move', () => {
    const { c, goToDemo } = setup()
    goToDemo()
    c.handleToolCall('move', { san: 'e4' })
    expect(c.handleToolCall('move', { san: 'e4' }).ok).toBe(false)
    expect(c.state.applied).toBe(1)
  })

  it('rejects move on a segment without a demo and non-string args', () => {
    const { c, goToDemo } = setup()
    expect(c.handleToolCall('move', { san: 'e4' }).ok).toBe(false)
    goToDemo()
    expect(c.handleToolCall('move', {}).ok).toBe(false)
    expect(c.handleToolCall('move', { san: 5 }).ok).toBe(false)
  })

  it('rejects a move after the demo is complete', () => {
    const { c, goToDemo } = setup()
    goToDemo()
    c.handleToolCall('move', { san: 'e4' })
    c.handleToolCall('move', { san: 'Qxf7#' })
    expect(c.handleToolCall('move', { san: 'Qxf7#' }).ok).toBe(false)
    expect(c.state.applied).toBe(2)
  })
})

describe('next_segment', () => {
  it('is rejected while the demo has pending moves, accepted after', () => {
    const { c, goToDemo } = setup()
    goToDemo()
    c.handleToolCall('move', { san: 'e4' })
    expect(c.handleToolCall('next_segment', {}).ok).toBe(false)
    expect(c.state.segment).toBe(1)
    c.handleToolCall('move', { san: 'Qxf7#' })
    expect(c.handleToolCall('next_segment', {}).ok).toBe(true)
    expect(c.state).toMatchObject({ segment: 2, applied: 0 })
  })

  it('clears the board for a segment without demo and sets it for one with demo', () => {
    const { c, onBoard } = setup()
    c.handleToolCall('next_segment', {})
    expect(onBoard).toHaveBeenLastCalledWith({ fen: 'fen1', moves: ['e4', 'Qxf7#'], applied: 0 })
    c.handleToolCall('move', { san: 'e4' })
    c.handleToolCall('move', { san: 'Qxf7#' })
    c.handleToolCall('next_segment', {})
    expect(onBoard).toHaveBeenLastCalledWith(undefined)
  })

  it('is rejected on the last segment', () => {
    const { c } = setup({ segments: [{ index: 0 }] })
    expect(c.handleToolCall('next_segment', {}).ok).toBe(false)
  })
})

describe('finish_module', () => {
  it('is rejected before the last segment, accepted on it, and closes on the next turn complete', () => {
    const { c, onClose } = setup({ segments: [{ index: 0 }, { index: 1 }] })
    expect(c.handleToolCall('finish_module', {}).ok).toBe(false)
    c.handleToolCall('next_segment', {})
    expect(c.handleToolCall('finish_module', {}).ok).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
    c.onTurnComplete()
    expect(onClose).toHaveBeenCalledWith('finished')
  })

  it('is rejected on the last segment while its demo is unfinished', () => {
    const { c } = setup({ segments: [{ index: 0, board: { fen: 'f', moves: ['e4'] } }] })
    expect(c.handleToolCall('finish_module', {}).ok).toBe(false)
  })
})

describe('off_topic', () => {
  it('warns on strikes 1 and 2 with the remaining count and emits strike events', () => {
    const { c, events, onClose } = setup()
    const a = c.handleToolCall('off_topic', {})
    expect(a.ok).toBe(true)
    expect(a.message).toContain('2 warnings left')
    const b = c.handleToolCall('off_topic', {})
    expect(b.message).toContain('1 warning left')
    expect(events.filter((e) => e.type === 'strike').map((e) => (e as { count: number }).count)).toEqual([1, 2])
    c.onTurnComplete()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('3rd strike says goodbye and closes only on the next turn complete', () => {
    const { c, onClose } = setup()
    c.handleToolCall('off_topic', {})
    c.handleToolCall('off_topic', {})
    const third = c.handleToolCall('off_topic', {})
    expect(third.message).toMatch(/goodbye/i)
    expect(onClose).not.toHaveBeenCalled()
    c.onTurnComplete()
    expect(onClose).toHaveBeenCalledWith('off_topic_limit')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('after closing', () => {
  it('every tool call fails and changes nothing', () => {
    const { c, goToDemo, onBoard } = setup()
    goToDemo()
    for (let i = 0; i < 3; i++) c.handleToolCall('off_topic', {})
    c.onTurnComplete()
    onBoard.mockClear()
    for (const name of ['move', 'next_segment', 'off_topic', 'finish_module']) {
      expect(c.handleToolCall(name, { san: 'e4' }).ok).toBe(false)
    }
    expect(c.state).toMatchObject({ closed: true, segment: 1, applied: 0, strikes: 3 })
    expect(onBoard).not.toHaveBeenCalled()
  })

  it('unknown tools are rejected', () => {
    expect(setup().c.handleToolCall('delete_everything', {}).ok).toBe(false)
  })
})

describe('time limit and interruption', () => {
  it('tick closes once with time_limit after maxSeconds', () => {
    const { c, onClose, advance } = setup({ maxSeconds: 10 })
    advance(9_000)
    c.tick()
    expect(onClose).not.toHaveBeenCalled()
    advance(1_000)
    c.tick()
    c.tick()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledWith('time_limit')
  })

  it('onInterrupted keeps the applied moves', () => {
    const { c, goToDemo } = setup()
    goToDemo()
    c.handleToolCall('move', { san: 'e4' })
    c.onInterrupted()
    expect(c.state).toMatchObject({ segment: 1, applied: 1, closed: false })
  })
})

describe('events', () => {
  it('every tool call emits a tool_call event with its result', () => {
    const { c, events } = setup()
    c.handleToolCall('move', { san: 'e4' })
    expect(events).toEqual([
      { t: 1000, type: 'tool_call', name: 'move', args: { san: 'e4' }, result: expect.objectContaining({ ok: false }) },
    ])
  })
})

describe('initial and segment callbacks', () => {
  it('reports the board and segment 0 once at creation', () => {
    const { onBoard, onSegment } = setup({ segments: [{ index: 0, board: { fen: 'F0', moves: ['e4'] } }, { index: 1 }] })
    expect(onBoard).toHaveBeenCalledTimes(1)
    expect(onBoard).toHaveBeenCalledWith({ fen: 'F0', moves: ['e4'], applied: 0 })
    expect(onSegment).toHaveBeenCalledTimes(1)
    expect(onSegment).toHaveBeenCalledWith(0)
  })

  it('reports undefined at creation when segment 0 has no demo', () => {
    const { onBoard } = setup()
    expect(onBoard).toHaveBeenCalledWith(undefined)
  })

  it('reports a correct move and the segment change', () => {
    const { c, onBoard, onSegment } = setup({ segments: [{ index: 0, board: { fen: 'F0', moves: ['e4'] } }, { index: 1 }] })
    c.handleToolCall('move', { san: 'e4' })
    expect(onBoard).toHaveBeenLastCalledWith({ fen: 'F0', moves: ['e4'], applied: 1 })
    c.handleToolCall('next_segment', {})
    expect(onSegment).toHaveBeenLastCalledWith(1)
    expect(onBoard).toHaveBeenLastCalledWith(undefined)
  })
})
