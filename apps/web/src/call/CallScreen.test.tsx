import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CallScreen } from './CallScreen'
import { initialCallState, type CallState } from './callState'
import type { useLiveCall } from './useLiveCall'

vi.mock('../board/Board', () => ({ Board: ({ applied }: { applied: number }) => <div data-testid="board">{applied}</div> }))

type Call = ReturnType<typeof useLiveCall>

const inCall: CallState = {
  ...initialCallState,
  phase: 'in_call',
  step: 3,
  segment: 1,
  segmentCount: 3,
  secondsLeft: 760,
  maxSeconds: 900,
  board: { fen: '8/8/8/8/8/8/8/8 w - - 0 1', moves: ['Nf3', 'Ne7+', 'Kh1'], applied: 2 },
  caption: { role: 'tutor', text: 'El caballo salta.' },
}

function makeCall(state: Partial<CallState> = {}): Call {
  return { state: { ...inCall, ...state }, start: vi.fn(), hangUp: vi.fn(), setMuted: vi.fn() }
}

const show = (call: Call, onExit = vi.fn()) => ({
  onExit,
  ...render(<CallScreen lang="es" title="El tablero" call={call} moduleNumber={2} hasNext onNext={vi.fn()} onExit={onExit} />),
})

describe('CallScreen', () => {
  it('idle shows the title and a "Llamar al tutor" button that starts the call', async () => {
    const call = makeCall({ ...initialCallState })
    show(call)
    expect(screen.getByRole('heading', { name: 'El tablero' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Llamar al tutor' }))
    expect(call.start).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('board')).not.toBeInTheDocument()
  })

  it('in call shows title, lesson chip, clock, board label and captions', () => {
    show(makeCall())
    expect(screen.getByRole('heading', { name: 'El tablero' })).toBeInTheDocument()
    expect(screen.getByText('Lección 2 de 3')).toBeInTheDocument()
    expect(screen.getByText(/12:40/)).toBeInTheDocument()
    expect(screen.getByTestId('board')).toHaveTextContent('2')
    expect(screen.getByText('Jugada 2 de 3 · Ne7+')).toBeInTheDocument()
    const live = document.querySelector('[aria-live="polite"]') as HTMLElement
    expect(live).not.toBeNull()
    expect(within(live).getByText('El caballo salta.')).toBeInTheDocument()
  })

  it('in call the shell bar shows the module, lesson chip, time left and a back button', async () => {
    const { onExit } = show(makeCall())
    expect(screen.getByText(/^Módulo 2/)).toHaveTextContent('Módulo 2 · El tablero')
    expect(screen.getByText('Lección 2 de 3')).toBeInTheDocument()
    expect(screen.getByText(/12:40/)).toHaveTextContent('Quedan 12:40 min')
    await userEvent.click(screen.getByRole('button', { name: 'Módulos' }))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('keeps the time-left words for screen readers on mobile (sr-only, not hidden)', () => {
    show(makeCall())
    expect(screen.getByText('Quedan').className).toContain('max-md:sr-only')
    expect(screen.getByText('min').className).toContain('max-md:sr-only')
  })

  it('in call with the board the tutor panel shows "En llamada" with the elapsed time', () => {
    show(makeCall())
    expect(screen.getByText('Tutor', { selector: 'div' })).toBeInTheDocument()
    expect(screen.getByText('En llamada · 02:20')).toBeInTheDocument()
    expect(screen.getByText('Avisos')).toBeInTheDocument()
  })

  it('hiding the board shows the call-only card: elapsed clock, no tutor states, board toggle back', async () => {
    show(makeCall())
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar tablero' }))
    expect(screen.getByText('En llamada · 02:20')).toBeInTheDocument()
    expect(screen.queryByText(/Escuchando|Hablando|Pensando/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Mostrar tablero' })).toBeInTheDocument()
    expect(screen.getByText(/12:40/)).toHaveTextContent('Quedan 12:40 min')
  })

  it('idle has the module in the bar but no lesson chip or clock', () => {
    show(makeCall({ ...initialCallState }))
    expect(screen.getByText(/^Módulo 2/)).toHaveTextContent('Módulo 2 · El tablero')
    expect(screen.queryByText(/Lección \d/)).toBeNull()
    expect(screen.queryByText(/Quedan/)).toBeNull()
    // accessible name is the visible text (WCAG 2.5.3), no divergent aria-label
    const back = screen.getByRole('button', { name: 'Módulos' })
    expect(back).not.toHaveAttribute('aria-label')
  })

  it('the captions eyebrow names the current speaker', () => {
    const { rerender, onExit } = show(makeCall())
    expect(screen.getByText('Subtítulos · Tutor')).toBeInTheDocument()
    rerender(<CallScreen lang="es" title="El tablero" call={makeCall({ caption: { role: 'student', text: 'Hola' } })} moduleNumber={2} hasNext onNext={vi.fn()} onExit={onExit} />)
    expect(screen.getByText('Subtítulos · Tú')).toBeInTheDocument()
  })

  it('labels the starting position', () => {
    show(makeCall({ board: { ...inCall.board!, applied: 0 } }))
    expect(screen.getByText('Posición inicial')).toBeInTheDocument()
  })

  it.each([
    [0, 'Sin avisos'],
    [1, 'Quedan 2 avisos'],
    [2, 'Queda 1 aviso'],
  ])('with %i strikes says "%s"', (strikes, text) => {
    show(makeCall({ strikes }))
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByText('Avisos')).toBeInTheDocument()
  })

  it('mute reflects aria-pressed and calls setMuted', async () => {
    const call = makeCall()
    const { rerender, onExit } = show(call)
    const mute = screen.getByRole('button', { name: 'Silenciar micrófono' })
    expect(mute).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(mute)
    expect(call.setMuted).toHaveBeenCalledWith(true)
    const muted = makeCall({ muted: true })
    rerender(<CallScreen lang="es" title="El tablero" call={muted} moduleNumber={2} hasNext onNext={vi.fn()} onExit={onExit} />)
    const unmute = screen.getByRole('button', { name: 'Activar micrófono' })
    expect(unmute).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(unmute)
    expect(muted.setMuted).toHaveBeenCalledWith(false)
  })

  it('"Ocultar tablero" removes the board and flips its label', async () => {
    show(makeCall())
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar tablero' }))
    expect(screen.queryByTestId('board')).not.toBeInTheDocument()
    expect(screen.queryByText('Jugada 2 de 3 · Ne7+')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar tablero' }))
    expect(screen.getByTestId('board')).toBeInTheDocument()
  })

  it('"Colgar" hangs up then exits', async () => {
    const call = makeCall()
    const { onExit } = show(call)
    await userEvent.click(screen.getByRole('button', { name: 'Colgar' }))
    expect(call.hangUp).toHaveBeenCalledTimes(1)
    expect(onExit).toHaveBeenCalledTimes(1)
    expect(vi.mocked(call.hangUp).mock.invocationCallOrder[0]).toBeLessThan(onExit.mock.invocationCallOrder[0])
  })

  it.each([
    ['idle', { ...initialCallState }],
    ['in_call', undefined],
  ] as const)('%s renders no nested main landmark', (_n, over) => {
    show(over ? makeCall(over) : makeCall())
    expect(document.querySelector('main')).toBeNull()
  })

  it('has no text mode', () => {
    show(makeCall())
    expect(screen.queryByRole('button', { name: /Escribir/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('with 3 strikes says there are no warnings left', () => {
    show(makeCall({ strikes: 3 }))
    expect(screen.getByText('No quedan avisos')).toBeInTheDocument()
  })

  it('connecting at step 2 marks only the second step as current', () => {
    show(makeCall({ phase: 'connecting', step: 2 }))
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[1]).toHaveAttribute('aria-current', 'step')
    expect(items[0]).not.toHaveAttribute('aria-current')
    expect(items[2]).not.toHaveAttribute('aria-current')
  })

  it('connecting shows the canvas eyebrow chip, the title and numbered steps', () => {
    show(makeCall({ phase: 'connecting', step: 2 }))
    const heading = screen.getByRole('heading', { name: 'Preparando tu llamada' })
    expect(heading.previousElementSibling).toHaveTextContent('Conectando')
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('1Listo: Permiso del micrófono')
    expect(items[1]).toHaveTextContent('2Conectando con el tutor')
    expect(items[2]).toHaveTextContent('3Esperando que el tutor salude')
    expect(items[1].className).toContain('font-bold')
    expect(items[2].firstElementChild?.className).toContain('border-dashed')
    expect(items[1].firstElementChild?.className).toContain('bg-tan')
    expect(document.querySelector('main main')).toBeNull()
  })

  it('connecting: a finished step has a visually hidden "Listo" text', () => {
    show(makeCall({ phase: 'connecting', step: 3 }))
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Listo')
    expect(items[1]).toHaveTextContent('Listo')
    expect(items[2]).not.toHaveTextContent('Listo')
  })

  it('idle has a "Volver" button that exits', async () => {
    const { onExit } = show(makeCall({ ...initialCallState }))
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('connecting has a "Cancelar" button that hangs up then exits', async () => {
    const call = makeCall({ phase: 'connecting', step: 2 })
    const { onExit } = show(call)
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(call.hangUp).toHaveBeenCalledTimes(1)
    expect(onExit).toHaveBeenCalledTimes(1)
    expect(vi.mocked(call.hangUp).mock.invocationCallOrder[0]).toBeLessThan(onExit.mock.invocationCallOrder[0])
  })

  it('connecting announces the current step in the status region', () => {
    const { rerender, onExit } = show(makeCall({ phase: 'connecting', step: 2 }))
    expect(screen.getByRole('status')).toHaveTextContent('Conectando con el tutor')
    rerender(<CallScreen lang="es" title="El tablero" call={makeCall({ phase: 'connecting', step: 3 })} moduleNumber={2} hasNext onNext={vi.fn()} onExit={onExit} />)
    expect(screen.getByRole('status')).toHaveTextContent('Esperando que el tutor salude')
  })

  it('without a board there is no board toggle and no empty second column', () => {
    show(makeCall({ board: undefined }))
    expect(screen.queryByRole('button', { name: 'Ocultar tablero' })).not.toBeInTheDocument()
    expect(screen.getByText('En llamada · 02:20')).toBeInTheDocument()
  })

  it('hiding the board swaps the board layout for the centered call-only card', async () => {
    show(makeCall())
    expect(screen.getByTestId('board')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar tablero' }))
    expect(screen.queryByTestId('board')).toBeNull()
    expect(screen.getByText('Subtítulos · Tutor')).toBeInTheDocument()
  })

  it('captions name the speaker', () => {
    const { rerender, onExit } = show(makeCall())
    const live = () => document.querySelector('[aria-live="polite"]') as HTMLElement
    expect(live()).toHaveTextContent('Tutor: El caballo salta.')
    rerender(<CallScreen lang="es" title="El tablero" call={makeCall({ caption: { role: 'student', text: 'Hola' } })} moduleNumber={2} hasNext onNext={vi.fn()} onExit={onExit} />)
    expect(live()).toHaveTextContent('Tú: Hola')
  })

  it('failed shows the panel; its buttons retry and exit', async () => {
    const call = makeCall({ phase: 'failed', failure: 'connection' })
    const { onExit } = show(call)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(call.start).toHaveBeenCalledTimes(1)
    await userEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Volver a módulos' }))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('ended with a reason shows the panel', () => {
    show(makeCall({ phase: 'ended', endReason: 'time_limit' }), vi.fn())
    expect(screen.getByRole('heading', { name: 'Se acabó el tiempo' })).toBeInTheDocument()
  })
})
