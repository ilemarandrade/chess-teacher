import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LessonEvent, LessonRequest, Phase } from '../api/types'
import type { Progress } from '../store/progress'
import type { VoiceInput } from '../voice/input'
import type { VoiceOutput } from '../voice/output'
import { Lesson } from './Lesson'

// The real board needs a canvas-like DOM; here we only care how many moves were applied.
vi.mock('../board/Board', () => ({ Board: ({ applied }: { applied: number }) => <div data-testid="board">{applied}</div> }))

const baseProgress: Progress = { name: 'Ana', lang: 'es', tourSeen: true, completed: [], segmentByModule: {} }
const done = (segmentIdx: number, phase: Phase): LessonEvent => ({ type: 'done', segmentIdx, phase })

afterEach(() => vi.useRealTimers())

function setup(opts: {
  script: LessonEvent[][]
  progress?: Progress
  listen?: string
  micSupported?: boolean
  voiceSupported?: boolean
  /** The fake voice reports idle by itself right after each speak(). */
  autoIdle?: boolean
  hangFirst?: boolean
}) {
  const script = [...opts.script]
  const requests: LessonRequest[] = []
  let hang = opts.hangFirst
  const step = vi.fn(async function* (req: LessonRequest, signal?: AbortSignal) {
    requests.push(req)
    yield* script.shift() ?? []
    if (hang) {
      hang = false
      await new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Error('aborted'))))
    }
  })
  let idleCb: (() => void) | undefined
  const voice: VoiceOutput = {
    speak: vi.fn(() => {
      if (opts.autoIdle) queueMicrotask(() => idleCb?.())
    }),
    stop: vi.fn(),
    onIdle: vi.fn((cb: () => void) => void (idleCb = cb)),
    voices: () => [],
    setVoice: vi.fn(),
    onVoicesChanged: vi.fn(),
    isSupported: () => opts.voiceSupported ?? false,
  }
  const input: VoiceInput = {
    isSupported: () => opts.micSupported ?? false,
    listen: vi.fn(async () => opts.listen ?? ''),
    cancel: vi.fn(),
  }
  const onProgress = vi.fn()
  const onExit = vi.fn()
  const view = render(
    <Lesson
      lang="es" name="Ana" moduleId="board" title="El tablero"
      progress={opts.progress ?? baseProgress}
      onProgress={onProgress} onExit={onExit} voice={voice} input={input} step={step} demoPauseMs={0}
    />,
  )
  return { requests, step, input, onProgress, onExit, voice, view, fireIdle: () => idleCb?.() }
}

describe('Lesson screen', () => {
  it('without speech recognition, shows Yes/Repeat/Doubt buttons and sends the answer', async () => {
    const { requests } = setup({
      script: [
        [done(0, 'narrate')],
        [{ type: 'text', delta: 'Explicación. ¿Quedó claro?' }, done(0, 'await_clear')],
        [done(1, 'narrate')],
        [done(1, 'narrate')],
      ],
    })
    const yesButton = await screen.findByRole('button', { name: 'Sí' })
    expect(screen.getByRole('button', { name: 'Repite' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tengo una duda' })).toBeInTheDocument()
    await userEvent.click(yesButton)
    await waitFor(() => expect(requests.some((r) => r.phase === 'await_clear' && r.userText === 'sí')).toBe(true))
  })

  it('silence after the question: nothing is sent and the buttons stay', async () => {
    const { requests } = setup({
      micSupported: true,
      listen: '',
      script: [[done(0, 'narrate')], [done(0, 'await_clear')]],
    })
    await screen.findByRole('button', { name: 'Sí' })
    expect(requests.filter((r) => r.phase === 'await_clear')).toHaveLength(0)
  })

  it('an error event shows Retry, and Retry repeats the same request', async () => {
    const { requests } = setup({ script: [[{ type: 'error', message: 'boom' }, done(0, 'greet')], [done(0, 'narrate')], []] })
    expect(await screen.findByText('Algo salió mal.')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(requests.length).toBeGreaterThanOrEqual(2))
    expect(requests[1]).toEqual(requests[0])
  })

  it('on complete: marks the module as completed, drops the saved segment and exits', async () => {
    const { onProgress, onExit } = setup({
      progress: { ...baseProgress, segmentByModule: {} },
      script: [[done(0, 'narrate')], [done(0, 'await_clear')], [done(0, 'await_close')], [done(0, 'complete')]],
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Sí' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Sí' }))
    await waitFor(() => expect(onExit).toHaveBeenCalled())
    const last = onProgress.mock.calls.at(-1)![0] as Progress
    expect(last.completed).toContain('board')
    expect(last.segmentByModule).not.toHaveProperty('board')
  })

  it('saves the current segment after each step', async () => {
    const { onProgress } = setup({ script: [[done(0, 'narrate')], [done(0, 'await_clear')]] })
    await screen.findByRole('button', { name: 'Sí' })
    const saved = onProgress.mock.calls.map((c) => (c[0] as Progress).segmentByModule.board)
    expect(saved).toContain(0)
  })

  it('with a saved segment it asks resume/restart first and does not call the API yet', async () => {
    const { step } = setup({ progress: { ...baseProgress, segmentByModule: { board: 2 } }, script: [] })
    expect(await screen.findByText('¿Retomamos donde ibas o empezamos desde el inicio?')).toBeInTheDocument()
    expect(step).not.toHaveBeenCalled()
  })

  it('Resume continues narrating the saved segment without greeting', async () => {
    const { requests } = setup({ progress: { ...baseProgress, segmentByModule: { board: 2 } }, script: [[done(2, 'await_clear')]] })
    await userEvent.click(await screen.findByRole('button', { name: 'Retomar' }))
    await waitFor(() => expect(requests[0]).toMatchObject({ phase: 'narrate', segmentIdx: 2 }))
  })

  it('Restart clears the saved segment and starts with the greeting', async () => {
    const { requests, onProgress } = setup({
      progress: { ...baseProgress, segmentByModule: { board: 2 } },
      script: [[done(0, 'await_clear')]],
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Empezar de nuevo' }))
    await waitFor(() => expect(requests[0]).toMatchObject({ phase: 'greet', segmentIdx: 0 }))
    expect((onProgress.mock.calls[0][0] as Progress).segmentByModule).not.toHaveProperty('board')
  })

  it('interrupting the greeting resumes at the greeting (never skips segment 0)', async () => {
    const { requests } = setup({
      hangFirst: true,
      micSupported: true,
      listen: 'tengo una duda',
      script: [[{ type: 'text', delta: 'Hola Ana.' }], [done(0, 'narrate')]],
    })
    await waitFor(() => expect(requests).toHaveLength(1))
    await userEvent.click(await screen.findByRole('button', { name: 'Mantén para hablar' }))
    await waitFor(() => expect(requests.length).toBeGreaterThanOrEqual(2))
    expect(requests[1]).toMatchObject({ phase: 'interrupt', resume: 'greet', userText: 'tengo una duda' })
  })

  it('the farewell is spoken before leaving the screen', async () => {
    const { onExit, fireIdle } = setup({
      voiceSupported: true,
      script: [[{ type: 'text', delta: 'Módulo completado.' }, done(0, 'complete')]],
    })
    await waitFor(() => expect(screen.getByText('Módulo completado.')).toBeInTheDocument())
    expect(onExit).not.toHaveBeenCalled()
    act(() => fireIdle())
    await waitFor(() => expect(onExit).toHaveBeenCalled())
  })

  const demo = (moves: { san: string; say?: string }[]): LessonEvent[] => [
    { type: 'text', delta: 'Explico el peón. ' },
    { type: 'board', fen: 'f', moves },
    { type: 'text', delta: '¿Alguna duda?' },
    done(0, 'await_clear'),
  ]
  const spokenTexts = (voice: VoiceOutput) => (voice.speak as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0])

  it('plays the demo one move at a time: explanation, then each move sentence, then the question', async () => {
    const { voice } = setup({
      voiceSupported: true,
      autoIdle: true,
      script: [[done(0, 'narrate')], demo([{ san: 'e4', say: 'Primera jugada.' }, { san: 'e5', say: 'Segunda jugada.' }])],
    })
    await waitFor(() => expect(spokenTexts(voice)).toContain('¿Alguna duda?'))
    expect(spokenTexts(voice)).toEqual(['Explico el peón.', 'Primera jugada.', 'Segunda jugada.', '¿Alguna duda?'])
    expect(screen.getByTestId('board')).toHaveTextContent('2')
  })

  it('a demo without moves does not block the lesson', async () => {
    const { voice } = setup({ voiceSupported: true, autoIdle: true, script: [[done(0, 'narrate')], demo([])] })
    await waitFor(() => expect(spokenTexts(voice)).toContain('¿Alguna duda?'))
    expect(screen.getByTestId('board')).toHaveTextContent('0')
  })

  it('interrupting in the middle of the demo stops the remaining move sentences', async () => {
    const { voice } = setup({
      voiceSupported: true,
      script: [[done(0, 'narrate')], demo([{ san: 'e4', say: 'Primera jugada.' }, { san: 'e5', say: 'Segunda jugada.' }])],
    })
    await waitFor(() => expect(spokenTexts(voice)).toEqual(['Explico el peón.']))
    // the voice is still "speaking": the demo has not started; the student cuts in
    await userEvent.click(await screen.findByRole('button', { name: 'Mantén para hablar' }))
    await new Promise((r) => setTimeout(r, 30))
    expect(spokenTexts(voice)).toEqual(['Explico el peón.'])
  })

  it('a request that never answers ends in Retry after the client timeout', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    setup({ hangFirst: true, script: [[]] })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000)
    })
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('leaving the screen cancels the microphone', async () => {
    const { input, view } = setup({ hangFirst: true, script: [[]] })
    view.unmount()
    expect(input.cancel).toHaveBeenCalled()
  })
})
