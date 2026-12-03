import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startLiveSession } from './session'
import type { TransportHandlers, LiveTransport } from './transport'
import type { PublicSegment, TraceEvent } from './types'

const segments: PublicSegment[] = [{ index: 0 }, { index: 1, board: { fen: 'fen1', moves: ['e4'] } }]
const prices = { inputPerMillion: 1_000_000, outputPerMillion: 2_000_000 } // 1 token = $1 / $2

function setup() {
  let t = 10_000
  let handlers!: TransportHandlers
  const transport = {
    connect: vi.fn(async () => {}),
    sendAudio: vi.fn(),
    sendText: vi.fn(),
    sendToolResponse: vi.fn(),
    close: vi.fn(),
  } satisfies LiveTransport
  const posted: TraceEvent[][] = []
  const player = { play: vi.fn(), stopNow: vi.fn() }
  const onBoard = vi.fn()
  const onSegment = vi.fn()
  const onClosed = vi.fn()
  const onCaption = vi.fn()
  const session = startLiveSession({
    token: { token: 'tok', model: 'm', segments, maxSessionSeconds: 30 },
    lang: 'en',
    sessionId: 'session-1',
    prices,
    now: () => t,
    createTransport: (h) => ((handlers = h), transport),
    postTrace: async (_id, events) => void posted.push(events),
    player,
    onBoard,
    onSegment,
    onCaption,
    onClosed,
  })
  const all = () => posted.flat()
  return { session, transport, handlers: () => handlers, posted, all, player, onBoard, onSegment, onClosed, onCaption, advance: (ms: number) => void (t += ms) }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('live session', () => {
  it('connects, and a move tool call reaches the controller and its result goes back to the model', () => {
    const { handlers, transport, onBoard, onSegment } = setup()
    expect(transport.connect).toHaveBeenCalled()
    handlers().onToolCall('c1', 'next_segment', {})
    handlers().onToolCall('c2', 'move', { san: 'e4' })
    expect(onSegment).toHaveBeenLastCalledWith(1)
    expect(onBoard).toHaveBeenLastCalledWith({ fen: 'fen1', moves: ['e4'], applied: 1 })
    expect(transport.sendToolResponse).toHaveBeenLastCalledWith('c2', 'move', expect.objectContaining({ ok: true }))
  })

  it('merges transcript chunks of one turn into one transcript event and shows captions live', () => {
    const { handlers, session, all, onCaption } = setup()
    handlers().onTranscript('student', 'hel')
    handlers().onTranscript('student', 'lo')
    handlers().onTurnComplete()
    handlers().onTranscript('tutor', 'Hi there')
    expect(onCaption).toHaveBeenCalledTimes(3)
    session.hangUp()
    const transcripts = all().filter((e) => e.type === 'transcript')
    expect(transcripts.map((e) => (e as { text: string }).text)).toEqual(['hello', 'Hi there'])
  })

  it('on interruption stops playback and keeps the board', () => {
    const { handlers, player, onBoard } = setup()
    handlers().onToolCall('c1', 'next_segment', {})
    handlers().onToolCall('c2', 'move', { san: 'e4' })
    onBoard.mockClear()
    handlers().onInterrupted()
    expect(player.stopNow).toHaveBeenCalled()
    expect(onBoard).not.toHaveBeenCalled()
  })

  it('opens the call with a greeting turn so the tutor starts speaking', async () => {
    const { transport } = setup()
    await vi.advanceTimersByTimeAsync(0)
    expect(transport.sendText).toHaveBeenCalledWith(expect.stringContaining('ready'))
  })

  it('plays tutor audio', () => {
    const { handlers, player } = setup()
    const pcm = new Int16Array([1, 2, 3])
    handlers().onAudio(pcm)
    expect(player.play).toHaveBeenCalledWith(pcm)
  })

  it('3rd off_topic closes after the turn completes and posts closed: off_topic_limit with usage', async () => {
    const { handlers, transport, all, posted, onClosed } = setup()
    handlers().onUsage({ inputTokens: 10, outputTokens: 5 })
    for (const id of ['a', 'b', 'c']) handlers().onToolCall(id, 'off_topic', {})
    expect(transport.close).not.toHaveBeenCalled()
    handlers().onTurnComplete()
    await vi.advanceTimersByTimeAsync(0)
    expect(transport.close).toHaveBeenCalled()
    expect(onClosed).toHaveBeenCalledWith('off_topic_limit')
    const usage = all().find((e) => e.type === 'usage') as Extract<TraceEvent, { type: 'usage' }>
    expect(usage).toMatchObject({ inputTokens: 10, outputTokens: 5, costUsd: 20 })
    const last = posted.at(-1)!.at(-1)!
    expect(last).toMatchObject({ type: 'closed', reason: 'off_topic_limit' })
  })

  it('hangUp posts closed: hangup once', () => {
    const { session, all, transport } = setup()
    session.hangUp()
    session.hangUp()
    expect(all().filter((e) => e.type === 'closed')).toEqual([expect.objectContaining({ reason: 'hangup' })])
    expect(transport.close).toHaveBeenCalledTimes(1)
  })

  it('ticks the controller every second: time limit posts closed: time_limit', async () => {
    const { all, onClosed, advance } = setup()
    advance(31_000)
    await vi.advanceTimersByTimeAsync(1000)
    expect(onClosed).toHaveBeenCalledWith('time_limit')
    expect(all().some((e) => e.type === 'closed' && e.reason === 'time_limit')).toBe(true)
  })

  it('a connection failure closes the call with reason error', async () => {
    const t = setup()
    // reconnect scenario: build a session whose connect rejects
    const onClosed = vi.fn()
    const posted: TraceEvent[][] = []
    startLiveSession({
      token: { token: 'tok', model: 'm', segments, maxSessionSeconds: 30 },
      lang: 'en',
      sessionId: 's2',
      prices,
      createTransport: () => ({ connect: async () => Promise.reject(new Error('boom')), sendAudio() {}, sendText() {}, sendToolResponse() {}, close() {} }),
      postTrace: async (_id, e) => void posted.push(e),
      player: { play() {}, stopNow() {} },
      onBoard() {},
      onSegment() {},
      onCaption() {},
      onClosed,
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(onClosed).toHaveBeenCalledWith('error')
    expect(posted.flat().some((e) => e.type === 'closed' && e.reason === 'error')).toBe(true)
    void t
  })

  it('emits a latency event from the end of the student turn to the first tutor audio', () => {
    const { handlers, advance, session, all } = setup()
    handlers().onTranscript('student', 'what is a pawn')
    advance(850)
    handlers().onAudio(new Int16Array([1]))
    handlers().onAudio(new Int16Array([2])) // only the first chunk counts
    session.hangUp()
    expect(all().filter((e) => e.type === 'latency')).toEqual([expect.objectContaining({ ms: 850 })])
  })

  it('forwards microphone audio', () => {
    const { session, transport } = setup()
    const pcm = new Int16Array([1])
    session.sendAudio(pcm)
    expect(transport.sendAudio).toHaveBeenCalledWith(pcm)
  })

  it('batches events: nothing is posted per event, only on the periodic flush or close', async () => {
    const { handlers, posted } = setup()
    handlers().onToolCall('a', 'off_topic', {})
    handlers().onToolCall('b', 'off_topic', {})
    expect(posted).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(3000)
    expect(posted).toHaveLength(1)
    expect(posted[0].length).toBeGreaterThanOrEqual(4)
  })
})
