import { describe, expect, it } from 'vitest'
import { callReducer, initialCallState, type CallAction, type CallState } from './callState'

const run = (actions: CallAction[], from: CallState = initialCallState) => actions.reduce(callReducer, from)
const connecting: CallAction[] = [{ type: 'start' }, { type: 'micGranted' }, { type: 'connected', segmentCount: 3, secondsLeft: 900 }]
const inCall = run([...connecting, { type: 'tutorSpoke' }])

describe('callReducer', () => {
  it('walks the happy path idle → connecting(1,2,3) → in_call', () => {
    const s1 = run([{ type: 'start' }])
    expect(s1).toMatchObject({ phase: 'connecting', step: 1 })
    const s2 = callReducer(s1, { type: 'micGranted' })
    expect(s2).toMatchObject({ phase: 'connecting', step: 2 })
    const s3 = callReducer(s2, { type: 'connected', segmentCount: 3, secondsLeft: 900 })
    expect(s3).toMatchObject({ phase: 'connecting', step: 3, segmentCount: 3, secondsLeft: 900 })
    expect(s3.maxSeconds).toBe(900)
    expect(callReducer(s3, { type: 'tutorSpoke' }).phase).toBe('in_call')
  })

  it('ignores closed after a failure', () => {
    const s = run([{ type: 'start' }, { type: 'failed', failure: 'mic' }, { type: 'closed', reason: 'hangup' }])
    expect(s).toMatchObject({ phase: 'failed', failure: 'mic' })
  })

  it('maps closed(error) to connection while connecting and cut in call', () => {
    expect(run([...connecting, { type: 'closed', reason: 'error' }])).toMatchObject({ phase: 'failed', failure: 'connection' })
    expect(callReducer(inCall, { type: 'closed', reason: 'error' })).toMatchObject({ phase: 'failed', failure: 'cut' })
  })

  it.each(['finished', 'off_topic_limit', 'time_limit'] as const)('ends with endReason %s', (reason) => {
    expect(callReducer(inCall, { type: 'closed', reason })).toMatchObject({ phase: 'ended', endReason: reason })
  })

  it('ends a hang-up without endReason', () => {
    const s = callReducer(inCall, { type: 'closed', reason: 'hangup' })
    expect(s.phase).toBe('ended')
    expect(s.endReason).toBeUndefined()
  })

  it('clamps strikes at 3', () => {
    expect(callReducer(inCall, { type: 'strike', count: 2 }).strikes).toBe(2)
    expect(callReducer(inCall, { type: 'strike', count: 7 }).strikes).toBe(3)
  })

  it('tracks board, segment, tick, captions and mute', () => {
    const board = { fen: 'x', moves: ['e4'], applied: 1 }
    const s = run(
      [
        { type: 'board', board },
        { type: 'segment', index: 1 },
        { type: 'tick', secondsLeft: 760 },
        { type: 'caption', role: 'tutor', text: 'Hola' },
        { type: 'caption', role: 'tutor', text: ', Ana' },
        { type: 'muted', muted: true },
      ],
      inCall,
    )
    expect(s).toMatchObject({ board, segment: 1, secondsLeft: 760, caption: { role: 'tutor', text: 'Hola, Ana' }, muted: true })
    expect(callReducer(s, { type: 'caption', role: 'student', text: 'Sí' }).caption).toEqual({ role: 'student', text: 'Sí' })
  })

  it('allows a retry after failing', () => {
    const s = run([{ type: 'start' }, { type: 'failed', failure: 'mic' }, { type: 'start' }])
    expect(s).toMatchObject({ phase: 'connecting', step: 1 })
    expect(s.failure).toBeUndefined()
  })

  it('keeps only a bounded tail of a long caption', () => {
    let s = initialCallState
    for (let i = 0; i < 100; i++) s = callReducer(s, { type: 'caption', role: 'tutor', text: 'abcdefghij' })
    expect(s.caption!.text.length).toBeLessThanOrEqual(300)
    expect(s.caption!.text.length).toBeGreaterThan(0)
    s = callReducer(s, { type: 'caption', role: 'tutor', text: 'FIN' })
    expect(s.caption!.text.endsWith('abcdefghijFIN')).toBe(true)
  })
})
