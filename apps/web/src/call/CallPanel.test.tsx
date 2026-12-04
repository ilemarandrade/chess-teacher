import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CallPanel } from './CallPanel'
import type { CallEnd, CallFailure } from './callState'

type Over = { failure?: CallFailure; end?: CallEnd; strikes?: number; hasNext?: boolean }

function show(over: Over) {
  const h = { onRetry: vi.fn(), onBack: vi.fn(), onNext: vi.fn() }
  render(<CallPanel lang="es" strikes={0} hasNext moduleNumber={2} {...h} {...over} />)
  return h
}

const buttons = () => screen.queryAllByRole('button').map((b) => b.textContent)

describe('CallPanel', () => {
  it('moves focus to the heading when it appears', () => {
    show({ failure: 'connection' })
    expect(screen.getByRole('heading', { name: 'No pudimos conectar' })).toHaveFocus()
  })

  it('mic: retry microphone + back', async () => {
    const h = show({ failure: 'mic' })
    expect(screen.getByRole('alert')).toHaveTextContent('micrófono')
    expect(buttons()).toEqual(['Reintentar micrófono', 'Volver a módulos'])
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar micrófono' }))
    expect(h.onRetry).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a módulos' }))
    expect(h.onBack).toHaveBeenCalledTimes(1)
  })

  it('connection: retry + back', async () => {
    const h = show({ failure: 'connection' })
    expect(screen.getByRole('heading', { name: 'No pudimos conectar' })).toBeInTheDocument()
    expect(buttons()).toEqual(['Reintentar', 'Volver a módulos'])
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(h.onRetry).toHaveBeenCalledTimes(1)
  })

  it('cut: retry + back and only claims completed modules are kept', async () => {
    const h = show({ failure: 'cut' })
    expect(screen.getByRole('heading', { name: 'Se cortó la llamada' })).toBeInTheDocument()
    expect(screen.getByText('Los módulos que ya completaste siguen guardados.')).toBeInTheDocument()
    expect(buttons()).toEqual(['Reintentar', 'Volver a módulos'])
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(h.onRetry).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['limit_daily', 'Límite diario alcanzado'],
    ['limit_global', 'El tutor está muy ocupado'],
    ['cooldown', 'Espera un momento'],
  ] as const)('%s: back only', async (failure, title) => {
    const h = show({ failure })
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
    expect(buttons()).toEqual(['Volver a módulos'])
    await userEvent.click(screen.getByRole('button', { name: 'Volver a módulos' }))
    expect(h.onBack).toHaveBeenCalledTimes(1)
    expect(h.onRetry).not.toHaveBeenCalled()
  })

  it('off_topic_limit: back only, with the strikes note', () => {
    show({ end: 'off_topic_limit', strikes: 3 })
    expect(screen.getByRole('heading', { name: 'Llamada cerrada' })).toBeInTheDocument()
    expect(screen.getByText('Avisos usados: 3 de 3')).toBeInTheDocument()
    expect(buttons()).toEqual(['Volver a módulos'])
  })

  it('time_limit: continue module (retry) + back', async () => {
    const h = show({ end: 'time_limit' })
    expect(screen.getByRole('heading', { name: 'Se acabó el tiempo' })).toBeInTheDocument()
    expect(buttons()).toEqual(['Volver a llamar', 'Volver a módulos'])
    await userEvent.click(screen.getByRole('button', { name: 'Volver a llamar' }))
    expect(h.onRetry).toHaveBeenCalledTimes(1)
  })

  it('finished with a next module: next + back', async () => {
    const h = show({ end: 'finished' })
    expect(screen.getByRole('heading', { name: 'Módulo 2 completado' })).toBeInTheDocument()
    expect(buttons()).toEqual(['Siguiente módulo', 'Volver a módulos'])
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente módulo' }))
    expect(h.onNext).toHaveBeenCalledTimes(1)
    expect(h.onRetry).not.toHaveBeenCalled()
  })

  it('finished on the last module: back only', () => {
    show({ end: 'finished', hasNext: false })
    expect(buttons()).toEqual(['Volver a módulos'])
  })

  it.each([
    [{ failure: 'mic' }, 'Error', 'bg-tan'],
    [{ failure: 'limit_daily' }, 'Límite', 'border-dashed'],
    [{ end: 'off_topic_limit' }, 'Terminó', 'bg-tan'],
    [{ end: 'time_limit' }, 'Terminó', 'bg-tan'],
    [{ end: 'finished' }, 'Listo', 'bg-ink'],
  ] as const)('%j renders its chip %s with the canvas tone %s above the title', (over, chip, cls) => {
    show({ ...over })
    const el = screen.getByText(chip)
    expect(el.className).toContain(cls)
    expect(el.parentElement?.nextElementSibling?.tagName).toBe('H1')
  })

  it('shows the strikes note in a note box and a 44px+ button row', () => {
    show({ end: 'off_topic_limit', strikes: 3 })
    expect(screen.getByText('Avisos usados: 3 de 3').className).toContain('bg-cream')
    expect(screen.getByRole('button', { name: 'Volver a módulos' }).parentElement?.className).toContain('mt-auto')
  })

  it('renders in English', () => {
    render(<CallPanel lang="en" strikes={0} hasNext moduleNumber={1} failure="connection" onRetry={vi.fn()} onBack={vi.fn()} onNext={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })
})
