import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Header } from './Header'

const setup = (voices: string[], voiceName?: string) => {
  const onVoice = vi.fn()
  const onTestVoice = vi.fn()
  render(<Header lang="es" onLang={vi.fn()} voices={voices} voiceName={voiceName} onVoice={onVoice} onTestVoice={onTestVoice} />)
  return { onVoice, onTestVoice }
}

describe('Header voice picker', () => {
  it('offers Automática plus the voices, and reports the choice', async () => {
    const { onVoice } = setup(['Lucía', 'Paulina'])
    const select = screen.getByRole('combobox', { name: 'Voz' })
    expect(screen.getByRole('option', { name: 'Automática' })).toBeInTheDocument()
    await userEvent.selectOptions(select, 'Paulina')
    expect(onVoice).toHaveBeenCalledWith('Paulina')
    await userEvent.selectOptions(select, 'Automática')
    expect(onVoice).toHaveBeenLastCalledWith(undefined)
  })

  it('shows the saved voice as selected and has a test button', async () => {
    const { onTestVoice } = setup(['Lucía', 'Paulina'], 'Paulina')
    expect(screen.getByRole('combobox', { name: 'Voz' })).toHaveValue('Paulina')
    await userEvent.click(screen.getByRole('button', { name: 'Probar' }))
    expect(onTestVoice).toHaveBeenCalled()
  })

  it('hides the picker when the browser has no voices for the language', () => {
    setup([])
    expect(screen.queryByRole('combobox', { name: 'Voz' })).not.toBeInTheDocument()
  })
})
