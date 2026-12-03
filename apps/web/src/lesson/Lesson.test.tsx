import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { LessonEvent, LessonRequest, Phase } from '../api/types'
import type { Progress } from '../store/progress'
import type { VoiceInput } from '../voice/input'
import type { VoiceOutput } from '../voice/output'
import { Lesson } from './Lesson'

const baseProgress: Progress = { name: 'Ana', lang: 'es', tourSeen: true, completed: [], segmentByModule: {} }
const done = (segmentIdx: number, phase: Phase): LessonEvent => ({ type: 'done', segmentIdx, phase })

function setup(opts: { script: LessonEvent[][]; progress?: Progress; listen?: string; micSupported?: boolean }) {
  const script = [...opts.script]
  const requests: LessonRequest[] = []
  const step = vi.fn(async function* (req: LessonRequest) {
    requests.push(req)
    yield* script.shift() ?? []
  })
  const voice: VoiceOutput = { speak: vi.fn(), stop: vi.fn(), onIdle: vi.fn(), isSupported: () => false }
  const input: VoiceInput = {
    isSupported: () => opts.micSupported ?? false,
    listen: vi.fn(async () => opts.listen ?? ''),
  }
  const onProgress = vi.fn()
  const onExit = vi.fn()
  render(
    <Lesson
      lang="es" name="Ana" moduleId="board" title="El tablero"
      progress={opts.progress ?? baseProgress}
      onProgress={onProgress} onExit={onExit} voice={voice} input={input} step={step}
    />,
  )
  return { requests, step, input, onProgress, onExit }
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
})
