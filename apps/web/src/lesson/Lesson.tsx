import { useEffect, useRef, useState } from 'react'
import { lessonStep } from '../api/client'
import type { Lang, LessonRequest } from '../api/types'
import { Board } from '../board/Board'
import { t } from '../i18n'
import type { Progress } from '../store/progress'
import type { VoiceInput } from '../voice/input'
import type { VoiceOutput } from '../voice/output'
import { splitSentences } from '../voice/sentences'
import { applyEvent, beginRequest, buildRequest, initialState, resumeChoice, type LessonState } from './session'

interface Props {
  lang: Lang
  name: string
  moduleId: string
  title: string
  progress: Progress
  onProgress: (p: Progress) => void
  onExit: () => void
  voice: VoiceOutput
  input: VoiceInput
  step?: typeof lessonStep
  /** Pause between the moves of a board demo (tests set 0). */
  demoPauseMs?: number
}

type Mode = 'resume' | 'busy' | 'listening' | 'waiting' | 'error'

/*
 * Client side of the lesson. The loop is:
 *   send a request → stream events (speak each sentence as it arrives, show the
 *   board) → read the `done` position → decide what is next:
 *     phase narrate               → send the next narration automatically
 *     phase await_clear/await_close → open the mic for a few seconds; if the student
 *                                   says something send it, else show Yes/Repeat/Doubt buttons
 *     phase complete              → mark the module completed and leave
 * The "talk" button cuts the voice and the request, listens, and sends an `interrupt`.
 * `gen` is a counter: whenever something interrupts, it changes and any older
 * async flow notices it is stale and stops.
 */
export function Lesson(props: Props) {
  const { lang, name, moduleId, voice, input } = props
  const step = props.step ?? lessonStep
  const ctx = { lang, name }

  const [narration, setNarration] = useState('')
  const [board, setBoard] = useState<LessonState['board']>()
  const [applied, setApplied] = useState(0) // how many moves of the board demo are on the board
  const [mode, setMode] = useState<Mode>('busy')
  const [typed, setTyped] = useState('')

  const stateRef = useRef<LessonState>(initialState(moduleId))
  const progressRef = useRef(props.progress)
  progressRef.current = props.progress
  const gen = useRef(0)
  const abort = useRef<AbortController | null>(null)
  const lastReq = useRef<LessonRequest | null>(null)
  const speaking = useRef(false)
  const idleWaiters = useRef<(() => void)[]>([])
  const textBox = useRef<HTMLInputElement>(null)

  useEffect(() => {
    voice.onIdle(() => {
      speaking.current = false
      idleWaiters.current.splice(0).forEach((r) => r())
    })
  }, [voice])

  const speak = (text: string) => {
    if (!voice.isSupported() || !text.trim()) return
    speaking.current = true
    voice.speak(text, lang)
  }
  const waitIdle = () => (speaking.current ? new Promise<void>((r) => idleWaiters.current.push(r)) : Promise.resolve())
  const stopSpeaking = () => {
    voice.stop()
    speaking.current = false
    idleWaiters.current.splice(0).forEach((r) => r())
  }

  const saveSegment = (segmentIdx: number) => {
    const p = progressRef.current
    props.onProgress({ ...p, segmentByModule: { ...p.segmentByModule, [moduleId]: segmentIdx } })
  }
  // Saves the completion right away; leaving the screen waits (in afterStep) until the farewell is spoken.
  const markComplete = () => {
    const p = progressRef.current
    const { [moduleId]: _removed, ...rest } = p.segmentByModule
    props.onProgress({
      ...p,
      completed: p.completed.includes(moduleId) ? p.completed : [...p.completed, moduleId],
      segmentByModule: rest,
    })
  }

  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

  // Plays a board demo one move at a time: the move appears, the tutor explains it, a short pause, next.
  // Without a voice the pause is longer so the student can read. Stops as soon as `myGen` goes stale.
  const playDemo = async (moves: { san: string; say?: string }[], myGen: number) => {
    const pause = (props.demoPauseMs ?? 700) * (voice.isSupported() ? 1 : 3)
    setApplied(0)
    await sleep(pause)
    for (let i = 0; i < moves.length; i++) {
      if (myGen !== gen.current) return
      setApplied(i + 1)
      if (moves[i].say) setNarration(moves[i].say!)
      speak(moves[i].say ?? '')
      await waitIdle()
      await sleep(pause)
    }
  }

  // Sends one request and processes its stream.
  const run = async (req: LessonRequest) => {
    const myGen = ++gen.current
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    // Client-side timeout: a user interruption bumps `gen` (ignored below); a timeout does not, so it ends in Retry.
    const timer = setTimeout(() => ctrl.abort(), 30_000)
    lastReq.current = req
    stateRef.current = beginRequest(stateRef.current, req.phase)
    if (req.phase === 'narrate') {
      setNarration('')
      setBoard(undefined)
      setApplied(0)
    }
    setMode('busy')
    let buffer = ''
    let sawDone = false
    try {
      for await (const e of step(req, ctrl.signal)) {
        if (myGen !== gen.current) return
        stateRef.current = applyEvent(stateRef.current, e)
        if (e.type === 'done') sawDone = true
        if (e.type === 'text') {
          buffer += e.delta
          const { sentences, rest } = splitSentences(buffer)
          sentences.forEach(speak) // speak each finished sentence while the rest still streams
          buffer = rest
          setNarration(stateRef.current.lastNarration)
        } else if (e.type === 'board') {
          // The demo is a barrier: finish saying the explanation, play the moves, then go on with the stream.
          speak(buffer)
          buffer = ''
          await waitIdle()
          if (myGen !== gen.current) return
          setBoard(stateRef.current.board)
          await playDemo(e.moves, myGen)
          if (myGen !== gen.current) return
        } else if (e.type === 'action') speak(stateRef.current.lastNarration) // "repeat": replay, no LLM
      }
    } catch {
      clearTimeout(timer)
      if (myGen !== gen.current) return
      setMode('error')
      return
    }
    clearTimeout(timer)
    if (myGen !== gen.current) return
    if (!sawDone) return void setMode('error') // stream cut before the server said where to go next
    speak(buffer)
    await afterStep(myGen)
  }

  // Decides what happens after a request finished.
  const afterStep = async (myGen: number) => {
    const s = stateRef.current
    if (s.error) return void setMode('error')
    if (s.phase === 'complete') {
      markComplete()
      await waitIdle() // let the farewell finish before the screen closes
      if (myGen === gen.current) props.onExit()
      return
    }
    saveSegment(s.segmentIdx)
    await waitIdle() // let the agent finish talking before listening or moving on
    if (myGen !== gen.current) return
    if (s.phase === 'narrate') return void run(buildRequest(s, ctx))
    if (input.isSupported()) {
      setMode('listening')
      const heard = await input.listen(lang, { timeoutMs: 4000 })
      if (myGen !== gen.current) return
      if (heard) return void run(buildRequest(stateRef.current, ctx, heard))
    }
    setMode('waiting') // silence, or no speech recognition: Yes/Repeat/Doubt buttons
  }

  const answer = (text: string) => {
    const s = stateRef.current
    const waitingPhase = s.phase === 'await_clear' || s.phase === 'await_close'
    // An interruption remembers what was cut (greeting or a narration) so the lesson resumes there.
    const req = waitingPhase
      ? buildRequest(s, ctx, text)
      : { ...buildRequest(s, ctx, text), phase: 'interrupt' as const, resume: s.phase === 'greet' ? ('greet' as const) : ('narrate' as const) }
    void run(req)
    setTyped('')
  }

  // The "talk" button: cut the voice and the request, listen, send as an interruption.
  const talk = async () => {
    gen.current++
    abort.current?.abort()
    stopSpeaking()
    const myGen = gen.current
    if (!input.isSupported()) return void setMode('waiting')
    setMode('listening')
    const heard = await input.listen(lang, { timeoutMs: 8000 })
    if (myGen !== gen.current) return
    if (heard) answer(heard)
    else setMode('waiting')
  }

  // Start (or offer to resume) when the screen opens; cancel everything when it closes.
  useEffect(() => {
    const saved = progressRef.current.segmentByModule[moduleId]
    if (saved === undefined) void run(buildRequest(stateRef.current, ctx))
    else void askResume()
    return () => {
      gen.current++
      abort.current?.abort()
      voice.stop()
      input.cancel() // do not leave the microphone open after leaving the screen
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const askResume = async () => {
    const myGen = ++gen.current
    setMode('resume')
    speak(t(lang, 'resumeQuestion'))
    await waitIdle()
    if (myGen !== gen.current || !input.isSupported()) return
    const choice = resumeChoice(await input.listen(lang, { timeoutMs: 6000 }))
    if (myGen === gen.current && choice) chooseResume(choice)
  }
  const chooseResume = (choice: 'resume' | 'restart') => {
    const p = progressRef.current
    if (choice === 'resume') {
      speak(t(lang, 'resumed'))
      stateRef.current = initialState(moduleId, p.segmentByModule[moduleId], 'narrate')
    } else {
      const { [moduleId]: _removed, ...rest } = p.segmentByModule
      props.onProgress({ ...p, segmentByModule: rest })
      stateRef.current = initialState(moduleId)
    }
    void run(buildRequest(stateRef.current, ctx))
  }

  const yes = lang === 'es' ? 'sí' : 'yes'
  const again = lang === 'es' ? 'repite' : 'repeat'
  return (
    <section className="card">
      <h2>{props.title}</h2>
      {board && <Board fen={board.fen} moves={board.moves} applied={applied} />}
      <p className="narration" aria-live="polite">{narration}</p>

      {mode === 'resume' && (
        <div className="row">
          <p>{t(lang, 'resumeQuestion')}</p>
          <button onClick={() => chooseResume('resume')}>{t(lang, 'resume')}</button>
          <button onClick={() => chooseResume('restart')}>{t(lang, 'restart')}</button>
        </div>
      )}
      {mode === 'listening' && <p>{t(lang, 'listening')}</p>}
      {mode === 'error' && <p>{t(lang, 'errorGeneric')}</p>}
      {mode === 'error' && (
        <button onClick={() => lastReq.current && void run(lastReq.current)}>{t(lang, 'retry')}</button>
      )}
      {mode === 'waiting' && (
        <div className="row">
          <button onClick={() => answer(yes)}>{t(lang, 'yes')}</button>
          <button onClick={() => answer(again)}>{t(lang, 'repeat')}</button>
          <button onClick={() => textBox.current?.focus()}>{t(lang, 'doubt')}</button>
          <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) answer(typed.trim()) }}>
            <input ref={textBox} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t(lang, 'typeHere')} />
            <button type="submit">{t(lang, 'send')}</button>
          </form>
        </div>
      )}
      <div className="row" data-tour="lesson-controls">
        <button data-tour="talk-button" onPointerDown={() => void talk()}>{t(lang, 'talk')}</button>
        <button onClick={props.onExit}>{t(lang, 'back')}</button>
      </div>
    </section>
  )
}
