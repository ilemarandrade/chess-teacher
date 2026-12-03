import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Progress } from '../store/progress'
import { MicTest } from './MicTest'
import { TourScreen } from './TourScreen'

const progress: Progress = { name: 'Ana', lang: 'es', tourSeen: false, completed: [], segmentByModule: {} }

function fakeMeter() {
  const stop = vi.fn()
  let emit: (n: number) => void = () => {}
  const startMeter = vi.fn(async (cb: (n: number) => void) => {
    emit = cb
    return { stop }
  })
  return { startMeter, stop, emit: (n: number) => act(() => emit(n)) }
}

describe('MicTest', () => {
  it('says it hears you only after a loud enough level', async () => {
    const m = fakeMeter()
    render(<MicTest lang="es" startMeter={m.startMeter} />)
    await screen.findByRole('meter')
    m.emit(0.01)
    expect(screen.queryByText('Te escucho')).not.toBeInTheDocument()
    m.emit(0.2)
    expect(screen.getByRole('status')).toHaveTextContent('Te escucho')
  })
  it('shows the denied message and retries', async () => {
    const startMeter = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce({ stop: vi.fn() })
    render(<MicTest lang="es" startMeter={startMeter} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos usar el micrófono')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar micrófono' }))
    expect(await screen.findByRole('meter')).toBeInTheDocument()
    expect(startMeter).toHaveBeenCalledTimes(2)
  })
  it('stops the meter once on unmount', async () => {
    const m = fakeMeter()
    const { unmount } = render(<MicTest lang="es" startMeter={m.startMeter} />)
    await screen.findByRole('meter')
    unmount()
    expect(m.stop).toHaveBeenCalledTimes(1)
  })
})

describe('TourScreen', () => {
  const setup = (over: Partial<Parameters<typeof TourScreen>[0]> = {}) => {
    const m = fakeMeter()
    const update = vi.fn()
    const onDone = vi.fn()
    render(<TourScreen lang="es" progress={progress} update={update} onDone={onDone} startMeter={m.startMeter} {...over} />)
    return { m, update, onDone }
  }

  it('walks five steps and the last button finishes', async () => {
    const { update, onDone } = setup()
    expect(screen.getByRole('heading', { name: 'Tu micrófono' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Anterior' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('heading', { name: 'Prueba tu micrófono' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(screen.getByRole('heading', { name: 'Tu micrófono' })).toBeInTheDocument()
    for (let i = 0; i < 4; i++) await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('heading', { name: 'Controles de la llamada' })).toBeInTheDocument()
    expect(onDone).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Terminar' }))
    expect(update).toHaveBeenCalledWith({ ...progress, tourSeen: true })
    expect(onDone).toHaveBeenCalledTimes(1)
  })
  it('moves focus to the step heading when the step changes, not on mount', async () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Tu micrófono' })).not.toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('heading', { name: 'Prueba tu micrófono' })).toHaveFocus()
  })
  it('skip marks the tour as seen', async () => {
    const { update, onDone } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Omitir' }))
    expect(update).toHaveBeenCalledWith({ ...progress, tourSeen: true })
    expect(onDone).toHaveBeenCalledTimes(1)
  })
  it('runs the meter only on step 2 and stops it when leaving', async () => {
    const { m } = setup()
    expect(m.startMeter).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await screen.findByRole('meter')
    expect(m.startMeter).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(m.stop).toHaveBeenCalledTimes(1)
  })
})
