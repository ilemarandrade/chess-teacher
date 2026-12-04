import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'
import { Chip } from './Chip'
import { IconArrowRight, IconLock } from './icons'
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
  it('shows the course title', () => {
    render(<Header lang="es" onLang={() => {}} />)
    expect(screen.getByText('Curso de ajedrez')).toBeInTheDocument()
  })

  it('shows the current language and switches to the other on click', async () => {
    const onLang = vi.fn()
    const { rerender } = render(<Header lang="es" onLang={onLang} />)
    await userEvent.click(screen.getByRole('button', { name: 'Idioma: Español' }))
    expect(onLang).toHaveBeenCalledWith('en')
    rerender(<Header lang="en" onLang={onLang} />)
    expect(screen.getByText('Chess course')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Language: English' }))
    expect(onLang).toHaveBeenLastCalledWith('es')
  })

  it('disables the language button when langDisabled', async () => {
    const onLang = vi.fn()
    render(<Header lang="es" onLang={onLang} langDisabled />)
    const b = screen.getByRole('button', { name: 'Idioma: Español' })
    expect(b).toBeDisabled()
    await userEvent.click(b)
    expect(onLang).not.toHaveBeenCalled()
  })

  it('renders Help only with onHelp', () => {
    const { rerender } = render(<Header lang="es" onLang={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Ayuda' })).toBeNull()
    rerender(<Header lang="es" onLang={() => {}} onHelp={() => {}} />)
    expect(screen.getByRole('button', { name: 'Ayuda' })).toBeInTheDocument()
  })

  it('enlarges the header icons to 20px below md and keeps 18px on desktop', () => {
    render(<Header lang="es" onLang={() => {}} onHelp={() => {}} />)
    for (const b of screen.getAllByRole('button')) {
      const svg = b.querySelector('svg')
      expect(svg).toHaveAttribute('width', '18')
      expect(svg?.getAttribute('class')).toContain('max-md:size-5')
    }
  })

  it('keeps accessible names on the icon-only mobile buttons', () => {
    render(<Header lang="es" onLang={() => {}} onHelp={() => {}} />)
    for (const b of screen.getAllByRole('button')) expect(b).toHaveAccessibleName()
    // Mobile hides the visible label; the text stays in the DOM as screen-reader text.
    expect(screen.getByRole('button', { name: 'Idioma: Español' }).querySelector('.sr-only')).not.toBeNull()
  })
})

describe('Chip', () => {
  it('draws the lock tone with a dashed border and a leading icon', () => {
    render(<Chip tone="lock" icon={<IconLock size={14} />}>Bloqueado</Chip>)
    const chip = screen.getByText('Bloqueado')
    expect(chip.className).toContain('border-dashed')
    expect(chip.querySelector('svg')).not.toBeNull()
  })
})

describe('Button variants', () => {
  it('secondary does not use the tan shadow, primary does', () => {
    render(
      <>
        <Button variant="secondary">Sec</Button>
        <Button>Pri</Button>
      </>,
    )
    expect(screen.getByRole('button', { name: 'Sec' }).className).not.toMatch(/B58863|shadow-btn/)
    expect(screen.getByRole('button', { name: 'Pri' }).className).toMatch(/B58863|shadow-btn/)
  })

  it('places the icon after the label', () => {
    render(<Button icon={<IconArrowRight />}>Siguiente</Button>)
    const b = screen.getByRole('button', { name: 'Siguiente' })
    expect(b.lastElementChild?.tagName.toLowerCase()).toBe('svg')
  })
})
