import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'
import { Header } from './Header'
import { Segmented } from './Segmented'

describe('Button', () => {
  it('defaults to type="button" and fires onClick', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Go</Button>)
    const b = screen.getByRole('button', { name: 'Go' })
    expect(b).toHaveAttribute('type', 'button')
    await userEvent.click(b)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('does not fire when disabled', async () => {
    const onClick = vi.fn()
    render(<Button disabled onClick={onClick}>Go</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('Segmented', () => {
  it('marks filled, current and empty cells with an accessible name', () => {
    render(<Segmented total={5} filled={2} current={2} label="Progress 2 of 5" />)
    const img = screen.getByRole('img', { name: 'Progress 2 of 5' })
    const states = Array.from(img.children).map((c) => c.getAttribute('data-state'))
    expect(states.filter((s) => s === 'filled')).toHaveLength(2)
    expect(states.filter((s) => s === 'current')).toHaveLength(1)
    expect(states.filter((s) => s === 'empty')).toHaveLength(2)
  })
})

describe('Header', () => {
  it('calls onLang when the language changes', async () => {
    const onLang = vi.fn()
    render(<Header lang="es" onLang={onLang} />)
    await userEvent.selectOptions(screen.getByLabelText('Idioma'), 'en')
    expect(onLang).toHaveBeenCalledWith('en')
  })

  it('disables the select when langDisabled', () => {
    render(<Header lang="es" onLang={() => {}} langDisabled />)
    expect(screen.getByLabelText('Idioma')).toBeDisabled()
  })

  it('renders Help only with onHelp', () => {
    const { rerender } = render(<Header lang="en" onLang={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Help' })).toBeNull()
    rerender(<Header lang="en" onLang={() => {}} onHelp={() => {}} />)
    expect(screen.getByRole('button', { name: 'Help' })).toBeInTheDocument()
  })
})
