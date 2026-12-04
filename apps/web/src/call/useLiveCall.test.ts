import { act, renderHook, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { LiveSessionDeps } from '../live/session'
import type { LiveTokenResponse } from '../live/types'
import { useLiveCall, type CallDeps } from './useLiveCall'

const token: LiveTokenResponse = {
  token: 't',
  expiresAt: '',
  model: 'm',
  apiVersion: 'v1alpha',
  maxSessionSeconds: 900,
  segments: [{ index: 0 }, { index: 1 }, { index: 2 }],
}

function fakeDeps(opts: { mic?: 'deny'; tokenError?: Error } = {}) {
  let onChunk: ((pcm: Int16Array) => void) | undefined
  let session: LiveSessionDeps | undefined
  const mic = { stop: vi.fn() }
  const player = { play: vi.fn(), stopNow: vi.fn(), close: vi.fn() }
  const handle = { hangUp: vi.fn(), sendAudio: vi.fn() }
  const deps = {
    startMicrophone: vi.fn(async (cb: (pcm: Int16Array) => void) => {
      if (opts.mic === 'deny') throw new Error('NotAllowedError')
      onChunk = cb
      return mic
    }),
    fetchLiveToken: vi.fn(async () => {
      if (opts.tokenError) throw opts.tokenError
      return token
    }),
    createPlayer: vi.fn(() => player),
    startLiveSession: vi.fn((d: LiveSessionDeps) => {
      session = d
      // Like the real session: hanging up reports the closure synchronously.
      handle.hangUp.mockImplementation(() => d.onClosed('hangup'))
      return handle
    }),
  }
  return {
    deps: deps as unknown as CallDeps,
    raw: deps,
    mic,
    player,
    handle,
    chunk: (pcm: Int16Array) => onChunk?.(pcm),
    session: () => session!,
  }
}

const props = { lang: 'es' as const, name: 'Ana', moduleId: 'board' }

async function startCall(f: ReturnType<typeof fakeDeps>) {
  const hook = renderHook(() => useLiveCall(props, f.deps))
  act(() => hook.result.current.start())
  await waitFor(() => expect(f.raw.startLiveSession).toHaveBeenCalled())
  return hook
}

describe('useLiveCall', () => {
  it('asks for the microphone first; a denied mic never fetches a token (Review Focus 2)', async () => {
    const f = fakeDeps({ mic: 'deny' })
    const { result } = renderHook(() => useLiveCall(props, f.deps))
    act(() => result.current.start())
    await waitFor(() => expect(result.current.state.phase).toBe('failed'))
    expect(result.current.state.failure).toBe('mic')
    expect(f.raw.fetchLiveToken).not.toHaveBeenCalled()
  })

  it('requests the mic before the token', async () => {
    const f = fakeDeps()
    await startCall(f)
    expect(f.raw.startMicrophone.mock.invocationCallOrder[0]).toBeLessThan(f.raw.fetchLiveToken.mock.invocationCallOrder[0])
    expect(f.raw.fetchLiveToken).toHaveBeenCalledWith({ lang: 'es', name: 'Ana', moduleId: 'board' })
  })

  it.each([
    ['limit:ip_limit', 'limit_daily'],
    ['limit:global_limit', 'limit_global'],
    ['limit:cooldown', 'cooldown'],
    ['limit:weird', 'connection'],
    ['Failed to fetch', 'connection'],
  ])('maps token error %s to %s and releases the mic (Review Focus 3)', async (message, failure) => {
    const f = fakeDeps({ tokenError: new Error(message) })
    const { result } = renderHook(() => useLiveCall(props, f.deps))
    act(() => result.current.start())
    await waitFor(() => expect(result.current.state.phase).toBe('failed'))
    expect(result.current.state.failure).toBe(failure)
    expect(f.mic.stop).toHaveBeenCalledTimes(1)
    expect(f.raw.startLiveSession).not.toHaveBeenCalled()
  })

  it('issues one token for a synchronous double start (Review Focus 1)', async () => {
    const f = fakeDeps()
    const { result } = renderHook(() => useLiveCall(props, f.deps))
    act(() => {
      result.current.start()
      result.current.start()
    })
    await waitFor(() => expect(f.raw.startLiveSession).toHaveBeenCalled())
    expect(f.raw.startMicrophone).toHaveBeenCalledTimes(1)
    expect(f.raw.fetchLiveToken).toHaveBeenCalledTimes(1)
  })

  it('does not start on mount and issues one token under StrictMode (Review Focus 1)', async () => {
    const f = fakeDeps()
    const { result } = renderHook(() => useLiveCall(props, f.deps), { wrapper: StrictMode })
    expect(f.raw.startMicrophone).not.toHaveBeenCalled()
    expect(f.raw.fetchLiveToken).not.toHaveBeenCalled()
    act(() => result.current.start())
    await waitFor(() => expect(f.raw.startLiveSession).toHaveBeenCalled())
    expect(f.raw.fetchLiveToken).toHaveBeenCalledTimes(1)
    expect(f.raw.startLiveSession).toHaveBeenCalledTimes(1)
  })

  it('goes in call on the first tutor audio and follows the controller callbacks', async () => {
    const f = fakeDeps()
    const { result } = await startCall(f)
    expect(result.current.state).toMatchObject({ phase: 'connecting', step: 3, segmentCount: 3, secondsLeft: 900 })
    act(() => f.session().player.play(new Int16Array(2)))
    expect(result.current.state.phase).toBe('in_call')
    expect(f.player.play).toHaveBeenCalledTimes(1)
    const board = { fen: 'f', moves: ['e4', 'e5'], applied: 1 }
    act(() => {
      f.session().onBoard(board)
      f.session().onSegment(1)
      f.session().onCaption('tutor', 'Hola')
      f.session().onEvent?.({ t: 0, type: 'strike', count: 2 })
    })
    expect(result.current.state).toMatchObject({ board, segment: 1, strikes: 2, caption: { role: 'tutor', text: 'Hola' } })
  })

  it('goes in call on the first tutor caption', async () => {
    const f = fakeDeps()
    const { result } = await startCall(f)
    act(() => f.session().onCaption('tutor', 'Hola'))
    expect(result.current.state.phase).toBe('in_call')
  })

  it('sends mic chunks only while not muted', async () => {
    const f = fakeDeps()
    const { result } = await startCall(f)
    const pcm = new Int16Array(4)
    f.chunk(pcm)
    expect(f.handle.sendAudio).toHaveBeenCalledTimes(1)
    act(() => result.current.setMuted(true))
    expect(result.current.state.muted).toBe(true)
    f.chunk(pcm)
    expect(f.handle.sendAudio).toHaveBeenCalledTimes(1)
    act(() => result.current.setMuted(false))
    f.chunk(pcm)
    expect(f.handle.sendAudio).toHaveBeenCalledTimes(2)
  })

  it('hangUp stops the mic, closes the player and hangs up once (Review Focus 4)', async () => {
    const f = fakeDeps()
    const { result, unmount } = await startCall(f)
    act(() => result.current.hangUp())
    act(() => result.current.hangUp())
    expect(result.current.state.phase).toBe('ended')
    unmount()
    expect(f.mic.stop).toHaveBeenCalledTimes(1)
    expect(f.player.close).toHaveBeenCalledTimes(1)
    expect(f.handle.hangUp).toHaveBeenCalledTimes(1)
  })

  it('unmounting mid-call cleans up exactly once and stops the clock (Review Focus 4)', async () => {
    const clear = vi.spyOn(globalThis, 'clearInterval')
    const f = fakeDeps()
    const { unmount } = await startCall(f)
    const before = clear.mock.calls.length
    unmount()
    expect(f.mic.stop).toHaveBeenCalledTimes(1)
    expect(f.player.close).toHaveBeenCalledTimes(1)
    expect(f.handle.hangUp).toHaveBeenCalledTimes(1)
    expect(clear.mock.calls.length).toBeGreaterThan(before)
    clear.mockRestore()
  })

  it('cleans up once when the session closes by itself', async () => {
    const f = fakeDeps()
    const { result, unmount } = await startCall(f)
    act(() => f.session().onCaption('tutor', 'Adiós'))
    act(() => f.session().onClosed('finished'))
    expect(result.current.state).toMatchObject({ phase: 'ended', endReason: 'finished' })
    unmount()
    expect(f.mic.stop).toHaveBeenCalledTimes(1)
    expect(f.player.close).toHaveBeenCalledTimes(1)
    expect(f.handle.hangUp).not.toHaveBeenCalled()
  })

  it('unmounting while the token is pending releases the mic and never opens a session', async () => {
    const f = fakeDeps()
    let resolveToken: (t: LiveTokenResponse) => void = () => {}
    f.raw.fetchLiveToken.mockImplementation(() => new Promise((r) => (resolveToken = r)))
    const { result, unmount } = renderHook(() => useLiveCall(props, f.deps))
    act(() => result.current.start())
    await waitFor(() => expect(f.raw.fetchLiveToken).toHaveBeenCalled())
    unmount()
    await act(async () => resolveToken(token))
    expect(f.mic.stop).toHaveBeenCalledTimes(1)
    expect(f.raw.startLiveSession).not.toHaveBeenCalled()
  })

  it('hanging up while the token is pending (cancel) releases the mic and never opens a session', async () => {
    const f = fakeDeps()
    let resolveToken: (t: LiveTokenResponse) => void = () => {}
    f.raw.fetchLiveToken.mockImplementation(() => new Promise((r) => (resolveToken = r)))
    const { result } = renderHook(() => useLiveCall(props, f.deps))
    act(() => result.current.start())
    await waitFor(() => expect(f.raw.fetchLiveToken).toHaveBeenCalled())
    act(() => result.current.hangUp())
    expect(f.mic.stop).toHaveBeenCalledTimes(1)
    await act(async () => resolveToken(token))
    expect(f.raw.startLiveSession).not.toHaveBeenCalled()
    expect(result.current.state.phase).not.toBe('failed')
  })

  it('counts down from the token maxSessionSeconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const f = fakeDeps()
      const { result } = await startCall(f)
      act(() => void vi.advanceTimersByTime(3000))
      expect(result.current.state.secondsLeft).toBeLessThanOrEqual(897)
      expect(result.current.state.secondsLeft).toBeGreaterThan(880)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a synchronous throw while creating the session fails with connection and releases everything', async () => {
    const f = fakeDeps()
    f.raw.startLiveSession.mockImplementation(() => {
      throw new Error('boom')
    })
    const clear = vi.spyOn(globalThis, 'clearInterval')
    const { result } = renderHook(() => useLiveCall(props, f.deps))
    act(() => result.current.start())
    await waitFor(() => expect(result.current.state.phase).toBe('failed'))
    expect(result.current.state.failure).toBe('connection')
    expect(f.mic.stop).toHaveBeenCalledTimes(1)
    expect(f.player.close).toHaveBeenCalledTimes(1)
    expect(clear).toHaveBeenCalled()
    clear.mockRestore()
    // The busy guard was reset: a retry starts again.
    f.raw.startLiveSession.mockImplementation((d: LiveSessionDeps) => {
      f.handle.hangUp.mockImplementation(() => d.onClosed('hangup'))
      return f.handle
    })
    act(() => result.current.start())
    await waitFor(() => expect(f.raw.startLiveSession).toHaveBeenCalledTimes(2))
  })

  it('a mic that resolves after unmount is stopped and nothing else starts', async () => {
    const f = fakeDeps()
    let resolveMic: (m: typeof f.mic) => void = () => {}
    f.raw.startMicrophone.mockImplementation(() => new Promise((r) => (resolveMic = r)))
    const { result, unmount } = renderHook(() => useLiveCall(props, f.deps))
    act(() => result.current.start())
    await waitFor(() => expect(f.raw.startMicrophone).toHaveBeenCalled())
    unmount()
    await act(async () => resolveMic(f.mic))
    expect(f.mic.stop).toHaveBeenCalledTimes(1)
    expect(f.raw.fetchLiveToken).not.toHaveBeenCalled()
    expect(f.raw.startLiveSession).not.toHaveBeenCalled()
  })

  it('onClosed(error) is connection while connecting and cut in call', async () => {
    const a = fakeDeps()
    const first = await startCall(a)
    act(() => a.session().onClosed('error'))
    expect(first.result.current.state).toMatchObject({ phase: 'failed', failure: 'connection' })

    const b = fakeDeps()
    const second = await startCall(b)
    act(() => b.session().onCaption('tutor', 'Hola'))
    act(() => b.session().onClosed('error'))
    expect(second.result.current.state).toMatchObject({ phase: 'failed', failure: 'cut' })
  })

  it.each(['failed', 'ended'] as const)('retry after %s creates new resources and fetches a new token', async (how) => {
    const f = fakeDeps()
    const { result } = await startCall(f)
    if (how === 'failed') act(() => f.session().onClosed('error'))
    else act(() => f.session().onClosed('finished'))
    expect(result.current.state.phase).toBe(how)
    act(() => result.current.start())
    await waitFor(() => expect(f.raw.startLiveSession).toHaveBeenCalledTimes(2))
    expect(f.raw.startMicrophone).toHaveBeenCalledTimes(2)
    expect(f.raw.fetchLiveToken).toHaveBeenCalledTimes(2)
    expect(f.raw.createPlayer).toHaveBeenCalledTimes(2)
    expect(result.current.state).toMatchObject({ phase: 'connecting', step: 3 })
  })

  it('mic chunks before the session exists are not sent', async () => {
    const f = fakeDeps()
    let resolveToken: (t: LiveTokenResponse) => void = () => {}
    f.raw.fetchLiveToken.mockImplementation(() => new Promise((r) => (resolveToken = r)))
    const { result } = renderHook(() => useLiveCall(props, f.deps))
    act(() => result.current.start())
    await waitFor(() => expect(f.raw.fetchLiveToken).toHaveBeenCalled())
    f.chunk(new Int16Array(4))
    expect(f.handle.sendAudio).not.toHaveBeenCalled()
    await act(async () => resolveToken(token))
    await waitFor(() => expect(f.raw.startLiveSession).toHaveBeenCalled())
    f.chunk(new Int16Array(4))
    expect(f.handle.sendAudio).toHaveBeenCalledTimes(1)
  })

  it('callbacks of a cancelled attempt no longer dispatch', async () => {
    const f = fakeDeps()
    const { result } = await startCall(f)
    const s = f.session()
    act(() => result.current.hangUp())
    const before = result.current.state
    act(() => {
      s.onBoard({ fen: 'x', moves: [], applied: 0 })
      s.onSegment(2)
      s.onCaption('tutor', 'tarde')
      s.onEvent?.({ t: 0, type: 'strike', count: 3 })
      s.player.play(new Int16Array(2))
    })
    expect(result.current.state).toEqual(before)
    expect(f.player.play).not.toHaveBeenCalled()
  })
})
