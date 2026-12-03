import { act, render, screen, waitFor } from '@testing-library/react'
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
    // Passive effects may flush after the DOM commit that findByText observes.
    await waitFor(() => {
      const calls = vi.mocked(voice.speak).mock.calls
      expect(calls[0]).toEqual(['Ana, empieza la prueba. Responde con calma.', 'es'])
      expect(calls[1][0]).toMatch(/^Pregunta uno/)
    })
  })

  it('does not grade twice when Submit is clicked again while grading is in flight', async () => {
    let finish: (r: GradeResult) => void = () => {}
    const grade = vi.fn(() => new Promise<GradeResult>((resolve) => { finish = resolve }))
    const voice: VoiceOutput = { speak: vi.fn(), stop: vi.fn(), onIdle: vi.fn(), voices: () => [], setVoice: vi.fn(), onVoicesChanged: vi.fn(), isSupported: () => false }
    render(<Exam lang="es" name="Ana" progress={progress} onProgress={vi.fn()} onDone={vi.fn()} voice={voice} loadExam={async () => questions} grade={grade} />)
    await userEvent.click(await screen.findByLabelText('a1'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('b1'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('c1'))
    const submit = screen.getByRole('button', { name: 'Enviar respuestas' })
    await userEvent.click(submit)
    await userEvent.click(submit)
    expect(submit).toBeDisabled()
    expect(grade).toHaveBeenCalledTimes(1)
    await act(async () => finish(result))
    expect(await screen.findByText(/67 %/)).toBeInTheDocument()
  })

  it('moves focus to the result heading when the result appears', async () => {
    const { } = setup()
    await userEvent.click(await screen.findByLabelText('a1'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('b1'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('c1'))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respuestas' }))
    const heading = await screen.findByRole('heading', { level: 1, name: '67 %' })
    expect(heading).toHaveFocus()
    expect(heading).toHaveAccessibleDescription(/2 de 3 correctas/)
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

  it('shows progress by question index and lettered radio options', async () => {
    setup()
    await screen.findByText('Pregunta uno')
    const cells = screen.getByRole('img', { name: /1/ }).querySelectorAll('[data-state]')
    expect(cells).toHaveLength(3)
    expect(cells[0]).toHaveAttribute('data-state', 'current')
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(3)
    expect(screen.getByRole('group', { name: 'Pregunta uno' })).toBeInTheDocument()
    expect(screen.getByLabelText('a2').closest('label')).toHaveAttribute('data-letter', 'B')
  })

  it('shows the big percent, correct-of-total, verdict and one grid cell per result', async () => {
    const graded: GradeResult = {
      correct: 2, total: 3, percent: 67, passed: false,
      results: [{ id: 'q1', correct: true }, { id: 'q2', correct: false }, { id: 'q3', correct: true }],
    }
    const grade = vi.fn(async () => graded)
    const voice: VoiceOutput = { speak: vi.fn(), stop: vi.fn(), onIdle: vi.fn(), voices: () => [], setVoice: vi.fn(), onVoicesChanged: vi.fn(), isSupported: () => false }
    const onDone = vi.fn()
    render(<Exam lang="es" name="Ana" progress={progress} onProgress={vi.fn()} onDone={onDone} voice={voice} loadExam={async () => questions} grade={grade} />)
    await userEvent.click(await screen.findByLabelText('a1'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('b1'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('c1'))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respuestas' }))
    expect(await screen.findByText('67 %')).toBeInTheDocument()
    expect(screen.getByText('2 de 3 correctas')).toBeInTheDocument()
    expect(screen.getByText(/Aún no aprobaste/)).toBeInTheDocument()
    expect(screen.getByText('Tus respuestas')).toBeInTheDocument()
    expect(screen.getByText('Oscuro: correcta · Punteado: incorrecta')).toBeInTheDocument()
    const cells = screen.getAllByTestId('answer-cell')
    expect(cells.map((c) => c.getAttribute('data-correct'))).toEqual(['true', 'false', 'true'])
    await userEvent.click(screen.getByRole('button', { name: 'Volver al mapa' }))
    expect(onDone).toHaveBeenCalled()
  })

  it('shows the grade error copy and resubmits the same answers', async () => {
    const grade = vi.fn().mockRejectedValueOnce(new Error('429')).mockResolvedValue(result)
    const voice: VoiceOutput = { speak: vi.fn(), stop: vi.fn(), onIdle: vi.fn(), voices: () => [], setVoice: vi.fn(), onVoicesChanged: vi.fn(), isSupported: () => false }
    render(<Exam lang="es" name="Ana" progress={progress} onProgress={vi.fn()} onDone={vi.fn()} voice={voice} loadExam={async () => questions} grade={grade} />)
    await userEvent.click(await screen.findByLabelText('a2'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('b1'))
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.click(await screen.findByLabelText('c3'))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respuestas' }))
    expect(await screen.findByText('No pudimos calificar tu prueba')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(grade).toHaveBeenCalledTimes(2))
    expect(grade).toHaveBeenLastCalledWith('es', [1, 0, 2])
  })

  it('shows the load error copy and reloads on retry', async () => {
    const loadExam = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(questions)
    const voice: VoiceOutput = { speak: vi.fn(), stop: vi.fn(), onIdle: vi.fn(), voices: () => [], setVoice: vi.fn(), onVoicesChanged: vi.fn(), isSupported: () => false }
    render(<Exam lang="es" name="Ana" progress={progress} onProgress={vi.fn()} onDone={vi.fn()} voice={voice} loadExam={loadExam} grade={vi.fn()} />)
    expect(await screen.findByText('No pudimos cargar la prueba')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Pregunta uno')).toBeInTheDocument()
    expect(loadExam).toHaveBeenCalledTimes(2)
  })
})
