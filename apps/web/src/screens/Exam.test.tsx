import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ExamQuestionPublic, GradeResult } from '../api/types'
import type { Progress } from '../store/progress'
import type { VoiceOutput } from '../voice/output'
import { Exam } from './Exam'

const questions: ExamQuestionPublic[] = [
  { id: 'q1', moduleId: 'board', prompt: 'Pregunta uno', options: ['a1', 'a2', 'a3'] },
  { id: 'q2', moduleId: 'movement', prompt: 'Pregunta dos', options: ['b1', 'b2', 'b3'] },
  { id: 'q3', moduleId: 'opening', prompt: 'Pregunta tres', options: ['c1', 'c2', 'c3'] },
]
const progress: Progress = { name: 'Ana', lang: 'es', tourSeen: true, completed: [], segmentByModule: {} }
const result: GradeResult = { correct: 2, total: 3, percent: 67, passed: false, results: [] }

function setup() {
  const grade = vi.fn(async (_lang: string, _answers: number[]) => result)
  const voice: VoiceOutput = { speak: vi.fn(), stop: vi.fn(), onIdle: vi.fn(), voices: () => [], setVoice: vi.fn(), onVoicesChanged: vi.fn(), isSupported: () => true }
  const onProgress = vi.fn()
  const onDone = vi.fn()
  render(
    <Exam lang="es" name="Ana" progress={progress} onProgress={onProgress} onDone={onDone}
      voice={voice} loadExam={async () => questions} grade={grade} />,
  )
  return { grade, voice, onProgress, onDone }
}

describe('Exam screen', () => {
  it('speaks a greeting first, then asks the questions in order', async () => {
    const { voice } = setup()
    await screen.findByText('Pregunta uno')
    expect(voice.speak).toHaveBeenCalledWith('Ana, empieza la prueba. Responde con calma.', 'es')
  })

  it('does not allow moving on without an answer', async () => {
    setup()
    await screen.findByText('Pregunta uno')
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
  })

  it('sends the answers in order to grade, shows the percentage and saves the result', async () => {
    const { grade, onProgress } = setup()
    await userEvent.click(await screen.findByLabelText('a2'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('b1'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('c3'))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respuestas' }))
    await waitFor(() => expect(grade).toHaveBeenCalledWith('es', [1, 0, 2]))
    expect(await screen.findByText(/67 %/)).toBeInTheDocument()
    expect((onProgress.mock.calls[0][0] as Progress).examResult).toMatchObject({ percent: 67, passed: false })
  })

  it('shows Retry when the questions fail to load, and loads them on retry', async () => {
    const loadExam = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(questions)
    const voice: VoiceOutput = { speak: vi.fn(), stop: vi.fn(), onIdle: vi.fn(), voices: () => [], setVoice: vi.fn(), onVoicesChanged: vi.fn(), isSupported: () => false }
    render(<Exam lang="es" name="Ana" progress={progress} onProgress={vi.fn()} onDone={vi.fn()} voice={voice} loadExam={loadExam} grade={vi.fn()} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Pregunta uno')).toBeInTheDocument()
  })

  it('keeps the answers and shows Retry when grading fails', async () => {
    const grade = vi.fn().mockRejectedValueOnce(new Error('429')).mockResolvedValue(result)
    const voice: VoiceOutput = { speak: vi.fn(), stop: vi.fn(), onIdle: vi.fn(), voices: () => [], setVoice: vi.fn(), onVoicesChanged: vi.fn(), isSupported: () => false }
    render(<Exam lang="es" name="Ana" progress={progress} onProgress={vi.fn()} onDone={vi.fn()} voice={voice} loadExam={async () => questions} grade={grade} />)
    await userEvent.click(await screen.findByLabelText('a2'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('b1'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('c3'))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respuestas' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(grade).toHaveBeenLastCalledWith('es', [1, 0, 2]))
    expect(await screen.findByText(/67 %/)).toBeInTheDocument()
  })
})
