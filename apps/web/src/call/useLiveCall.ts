import { useEffect, useReducer, useRef, type RefObject } from 'react'
import { fetchLiveToken } from '../api/client'
import type { Lang } from '../api/types'
import { createPlayer, startMicrophone } from '../live/audio'
import { GEMINI_LIVE_PRICES } from '../live/cost'
import { startLiveSession } from '../live/session'
import { postTrace } from '../live/trace-client'
import { createGeminiTransport } from '../live/transport'
import { callReducer, initialCallState, type CallFailure, type CallState } from './callState'

export interface CallDeps {
  fetchLiveToken: typeof fetchLiveToken
  startMicrophone: typeof startMicrophone
  createPlayer: typeof createPlayer
  startLiveSession: typeof startLiveSession
}

const REAL_DEPS: CallDeps = { fetchLiveToken, startMicrophone, createPlayer, startLiveSession }

const TOKEN_FAILURES: Record<string, CallFailure> = {
  'limit:ip_limit': 'limit_daily',
  'limit:global_limit': 'limit_global',
  'limit:cooldown': 'cooldown',
}

const tokenFailure = (err: unknown): CallFailure => (err instanceof Error && TOKEN_FAILURES[err.message]) || 'connection'

interface Resources {
  mic?: { stop(): void }
  player?: { close(): void }
  session?: { hangUp(): void; sendAudio(pcm: Int16Array): void }
  timer?: ReturnType<typeof setInterval>
}

/** Takes the live resources out of the ref first, so a second call (or a re-entrant onClosed) does nothing. */
function release(res: RefObject<Resources>, hangUpSession: boolean) {
  const r = res.current
  res.current = {}
  if (r.timer !== undefined) clearInterval(r.timer)
  r.mic?.stop()
  r.player?.close()
  if (hangUpSession) r.session?.hangUp()
}

/** Bumping the attempt makes every callback of the running start() stale, then frees what it holds. */
function cancel(attempt: RefObject<number>, busy: RefObject<boolean>, res: RefObject<Resources>) {
  attempt.current++
  busy.current = false
  release(res, true)
}

/**
 * One live call. It only starts from `start()` (a user click), never from an effect.
 * The UI state comes only from the controller callbacks of `startLiveSession`.
 */
export function useLiveCall(
  { lang, name, moduleId }: { lang: Lang; name: string; moduleId: string },
  deps: CallDeps = REAL_DEPS,
): { state: CallState; start(): void; hangUp(): void; setMuted(m: boolean): void } {
  const [state, dispatch] = useReducer(callReducer, initialCallState)
  // Refs, not state: two synchronous start() calls must see the first one at once.
  const busy = useRef(false)
  const attempt = useRef(0)
  const res = useRef<Resources>({})
  const muted = useRef(false)

  useEffect(() => () => cancel(attempt, busy, res), [])

  async function run(id: number) {
    const stale = () => attempt.current !== id
    const fail = (failure: CallFailure) => {
      release(res, false)
      busy.current = false
      dispatch({ type: 'failed', failure })
    }

    // 1. Microphone first: a denied mic must not burn a token.
    let mic: { stop(): void }
    try {
      mic = await deps.startMicrophone((pcm) => {
        const session = res.current.session
        if (session && !muted.current) session.sendAudio(pcm)
      })
    } catch {
      if (!stale()) fail('mic')
      return
    }
    if (stale()) return mic.stop()
    res.current.mic = mic
    dispatch({ type: 'micGranted' })

    // 2. Token.
    let token: Awaited<ReturnType<CallDeps['fetchLiveToken']>>
    try {
      token = await deps.fetchLiveToken({ lang, name, moduleId })
    } catch (err) {
      if (!stale()) fail(tokenFailure(err))
      return
    }
    if (stale()) return
    dispatch({ type: 'connected', segmentCount: token.segments.length, secondsLeft: token.maxSessionSeconds })

    // 3. Player + session; the call is "in" once the tutor is heard (or captioned).
    const deadline = Date.now() + token.maxSessionSeconds * 1000
    const sessionToken = token
    try {
      const player = deps.createPlayer()
      res.current.player = player
      let spoke = false
      const tutorSpoke = () => {
        if (spoke) return
        spoke = true
        dispatch({ type: 'tutorSpoke' })
      }
      res.current.timer = setInterval(() => {
        dispatch({ type: 'tick', secondsLeft: Math.max(0, Math.round((deadline - Date.now()) / 1000)) })
      }, 1000)
      res.current.session = deps.startLiveSession({
        token: sessionToken,
        lang,
        sessionId: crypto.randomUUID(),
        prices: GEMINI_LIVE_PRICES,
        createTransport: (handlers) => createGeminiTransport(sessionToken.token, sessionToken.model, sessionToken.apiVersion, handlers),
        postTrace,
        player: {
          play(pcm) {
            if (stale()) return
            tutorSpoke()
            player.play(pcm)
          },
          stopNow: () => player.stopNow(),
        },
        onBoard: (board) => {
          if (!stale()) dispatch({ type: 'board', board })
        },
        onSegment: (index) => {
          if (!stale()) dispatch({ type: 'segment', index })
        },
        onCaption: (role, text) => {
          if (stale()) return
          if (role === 'tutor') tutorSpoke()
          dispatch({ type: 'caption', role, text })
        },
        onEvent: (e) => {
          if (!stale() && e.type === 'strike') dispatch({ type: 'strike', count: e.count })
        },
        onClosed: (reason) => {
          if (stale()) return
          release(res, false)
          busy.current = false
          dispatch({ type: 'closed', reason })
        },
      })
    } catch {
      // A synchronous throw must not leave the call stuck in "connecting" with live resources.
      // No await since the last stale() check, so a stale attempt here means a re-entrant hangUp()
      // already released everything; releasing again would free a newer attempt's resources.
      if (!stale()) fail('connection')
    }
  }

  return {
    state,
    start() {
      if (busy.current) return
      busy.current = true
      muted.current = false
      const id = ++attempt.current
      dispatch({ type: 'start' })
      void run(id)
    },
    hangUp() {
      cancel(attempt, busy, res)
      dispatch({ type: 'closed', reason: 'hangup' })
    },
    setMuted(m) {
      muted.current = m
      dispatch({ type: 'muted', muted: m })
    },
  }
}
