import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import type { ModuleInfo } from '../api/types'
import type { Progress, ProgressStore } from '../store/progress'
import { ModuleMap } from './ModuleMap'
import { Welcome } from './Welcome'

const modules: ModuleInfo[] = ['board', 'movement', 'capture-check', 'mate-draw', 'opening'].map((id) => ({
  id,
  title: `Módulo ${id}`,
  segments: 3,
  objectives: [],
}))
const progress = (completed: string[]): Progress => ({
  name: 'Ana',
  lang: 'es',
  tourSeen: true,
  completed,
  segmentByModule: {},
})

function memoryStore(initial: Progress | null): ProgressStore {
  let data = initial
  return { load: () => data, save: (p) => void (data = p), clear: () => void (data = null) }
}

beforeEach(() => localStorage.clear())

describe('Welcome', () => {
  it('does not enable Start for a name with only spaces', async () => {
    render(<Welcome lang="es" onStart={() => {}} />)
    await userEvent.type(screen.getByPlaceholderText('Tu nombre'), '   ')
    expect(screen.getByRole('button', { name: 'Comenzar' })).toBeDisabled()
  })

  it('calls onStart with the trimmed name', async () => {
    const onStart = vi.fn()
    render(<Welcome lang="es" onStart={onStart} />)
    await userEvent.type(screen.getByPlaceholderText('Tu nombre'), ' Ana ')
    await userEvent.click(screen.getByRole('button', { name: 'Comenzar' }))
    expect(onStart).toHaveBeenCalledWith('Ana')
  })

  it('renders the title, a labelled name field and a hidden decorative board', () => {
    const { container } = render(<Welcome lang="es" onStart={() => {}} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Aprende ajedrez hablando con tu tutor' })).toBeInTheDocument()
    expect(screen.getByLabelText('¿Cómo te llamas?')).toBe(screen.getByPlaceholderText('Tu nombre'))
    expect(screen.getByText('Curso para principiantes')).toBeInTheDocument()
    const board = screen.getByTestId('welcome-board')
    expect(board).toHaveAttribute('aria-hidden', 'true')
    expect(board.querySelectorAll('span.leading-none')).toHaveLength(14)
    expect(board.textContent).toContain('♞︎')
    expect(container.querySelector('h1')?.closest('[aria-hidden="true"]')).toBeNull()
  })
})

describe('ModuleMap', () => {
  const noop = () => {}
  const withObjectives: ModuleInfo[] = modules.map((m, i) =>
    i === 0 ? { ...m, objectives: ['Tablero', 'Casillas'] } : m,
  )
  const renderMap = (completed: string[], mods = modules, extra: Partial<Progress> = {}, onOpen = noop, onExam = noop) =>
    render(<ModuleMap lang="es" modules={mods} progress={{ ...progress(completed), ...extra }} onOpen={onOpen} onExam={onExam} />)
  const cardButtons = () => screen.getAllByRole('button', { name: /Empezar|Repasar/ })

  it('greets by name in the h1 and shows the eyebrow and the progress card', () => {
    renderMap(['board', 'movement'])
    expect(screen.getByRole('heading', { level: 1, name: 'Hola, Ana' })).toBeInTheDocument()
    expect(screen.getByText('Tus módulos')).toBeInTheDocument()
    expect(screen.getByText('Tu progreso')).toBeInTheDocument()
    expect(screen.getByText('2 de 5 módulos completados')).toBeInTheDocument()
    // compact mobile text, same card
    expect(screen.getByText('2 de 5 módulos')).toBeInTheDocument()
  })

  it('computes the progress text from the number of modules', () => {
    renderMap([], modules.slice(0, 3))
    expect(screen.getByText('0 de 3 módulos completados')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '0 de 3 módulos completados' })).toBeInTheDocument()
  })

  it('marks the bar cell of the next module as current', () => {
    renderMap(['board', 'movement'])
    const cells = screen.getByRole('img', { name: '2 de 5 módulos completados' }).querySelectorAll('[data-state]')
    expect([...cells].map((c) => c.getAttribute('data-state'))).toEqual(['filled', 'filled', 'current', 'empty', 'empty'])
  })

  it('shows title, objectives joined with a dot and the lesson count', () => {
    renderMap([], withObjectives)
    expect(screen.getByText('Módulo board')).toBeInTheDocument()
    expect(screen.getByText('Tablero · Casillas')).toBeInTheDocument()
    expect(screen.getAllByText('3 lecciones')).toHaveLength(5)
  })

  it('completed card: Completado chip with check icon, Repasar and a check badge', () => {
    renderMap(['board'])
    const card = cardButtons()[0]
    expect(card).toHaveTextContent('Completado')
    expect(card).toHaveTextContent('Repasar')
    expect(card.querySelectorAll('svg')).toHaveLength(2) // badge + chip
  })

  it('next card: number badge, lesson count and Empezar with an arrow', () => {
    renderMap(['board', 'movement'])
    const next = cardButtons()[2]
    expect(next).toHaveTextContent('3')
    expect(next).toHaveTextContent('3 lecciones')
    expect(next).toHaveTextContent('Empezar')
    expect(next.querySelector('[data-badge]')).toHaveTextContent('3')
    expect(next.querySelector('svg')).not.toBeNull()
    expect(next.className).toContain('bg-tan')
  })

  it('never shows in-progress wording', () => {
    renderMap(['board', 'movement'])
    expect(screen.queryByText(/En curso|vistas|Continuar/)).toBeNull()
  })

  it('only the first module is open at the start; the rest wait for the previous one', () => {
    const { container } = renderMap([])
    expect(cardButtons()).toHaveLength(1)
    expect(cardButtons()[0]).toHaveTextContent('Empezar')
    expect(container.querySelectorAll('[aria-disabled="true"]')).toHaveLength(5) // 4 modules + exam
    expect(screen.getByText('Completa el módulo 1 para desbloquear este módulo.')).toBeInTheDocument()
    expect(screen.getByText('Completa el módulo 4 para desbloquear este módulo.')).toBeInTheDocument()
  })

  it('locked module cards are dashed named groups with a Bloqueado chip and a lock icon, no emoji', () => {
    const { container } = renderMap([])
    const groups = screen.getAllByRole('group').filter((g) => g.textContent?.includes('Bloqueado'))
    expect(groups).toHaveLength(4)
    expect(groups[0]).toHaveAttribute('aria-disabled', 'true')
    expect(groups[0].className).toContain('border-dashed')
    expect(groups[0].querySelectorAll('svg')).toHaveLength(2) // badge + chip
    expect(container.textContent).not.toContain('🔒')
  })

  it('locked cards and the exam cell are groups named by their title and show a focus ring', () => {
    renderMap([])
    const locked = screen.getAllByRole('group').filter((g) => g.textContent?.includes('Bloqueado'))
    for (const g of locked) {
      expect(g).toHaveAccessibleName()
      expect(g.className).toContain('focus-visible:outline-4')
    }
    expect(screen.getByRole('group', { name: 'Prueba final' })).toHaveAttribute('data-tour', 'exam-button')
  })

  it('open cards are a single button with no block element inside', () => {
    const { container } = renderMap(['board'])
    expect(container.querySelectorAll('button div, button section, button p, button h3')).toHaveLength(0)
  })

  it('hides objectives below md on cards', () => {
    renderMap([], withObjectives)
    expect(screen.getByText('Tablero · Casillas').className).toContain('max-md:hidden')
  })

  it('keeps the grid and the header row from squeezing', () => {
    const { container } = renderMap([])
    const grid = container.querySelector('[data-tour="module-map"]')
    expect(grid?.className).toContain('grid-cols-1')
    expect(grid?.className).toContain('md:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]')
    expect(container.querySelector('section')?.className).toContain('max-w-[1280px]')
    expect(container.querySelector('section')?.className).toContain('mx-auto')
    expect(screen.getByTestId('progress-wrap').className).toContain('md:flex-[1_1_360px]')
  })

  it('exam cell: title, locked chip and reason until all modules are done; no question count', () => {
    renderMap(['board', 'movement', 'capture-check', 'mate-draw'])
    const exam = document.querySelector('[data-tour="exam-button"]') as HTMLElement
    expect(exam).toHaveTextContent('Prueba final')
    expect(exam).toHaveTextContent('Bloqueada')
    expect(exam).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('button', { name: 'Hacer la prueba' })).toBeNull()
    expect(exam).toHaveTextContent('Demuestra lo que aprendiste.')
    expect(screen.getByText('Termina los 5 módulos para hacer la prueba.')).toBeInTheDocument()
    expect(screen.queryByText(/preguntas/)).toBeNull()
  })

  it('unlocks the exam when all are done and opens it', async () => {
    const onExam = vi.fn()
    renderMap(modules.map((m) => m.id), modules, {}, noop, onExam)
    const exam = document.querySelector('[data-tour="exam-button"]') as HTMLElement
    expect(exam).not.toHaveTextContent('Bloqueada')
    await userEvent.click(screen.getByRole('button', { name: 'Hacer la prueba' }))
    expect(onExam).toHaveBeenCalledOnce()
  })

  it('shows the saved exam result', () => {
    renderMap(modules.map((m) => m.id), modules, { examResult: { percent: 80, passed: true, at: 'x' } })
    expect(screen.getByText('80 % — ¡Aprobaste!')).toBeInTheDocument()
  })

  it('with no modules the exam is locked and has no button', () => {
    renderMap([], [])
    expect(screen.queryByRole('button', { name: 'Hacer la prueba' })).toBeNull()
    expect(document.querySelector('[data-tour="exam-button"]')).toHaveAttribute('aria-disabled', 'true')
  })

  it('h1 is bold like the canvas and long names/titles can wrap', () => {
    const long = 'N'.repeat(35)
    render(<ModuleMap lang="es" modules={modules} progress={{ ...progress([]), name: long }} onOpen={() => {}} onExam={() => {}} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.className).toContain('font-bold')
    expect(screen.getByText(long).className).toContain('[overflow-wrap:anywhere]')
    expect(screen.getByText('Módulo board').className).toContain('[overflow-wrap:anywhere]')
  })

  it('locked reasons are tooltip boxes tied to their card and the exam cell', () => {
    renderMap([])
    const tips = screen.getAllByRole('tooltip')
    expect(tips).toHaveLength(5) // 4 locked modules + exam
    for (const tip of tips) {
      expect(tip.className).toContain('absolute')
      expect(tip.className).toContain('bg-ink')
      const owner = tip.parentElement as HTMLElement
      expect(owner).toHaveAttribute('aria-describedby', tip.id)
      expect(owner.className).toContain('relative')
    }
    expect(screen.getByRole('tooltip', { name: /módulo 1 para desbloquear/ })).toBeInTheDocument()
  })

  it('tips are hidden by default and reveal on hover or keyboard focus (CSS), card is focusable', async () => {
    renderMap([])
    const tip = screen.getByText('Completa el módulo 1 para desbloquear este módulo.')
    const card = tip.parentElement as HTMLElement
    expect(card).toHaveAttribute('tabindex', '0')
    expect(tip).toHaveAttribute('data-open', 'false')
    expect(tip.className).toContain('hidden')
    expect(tip.className).toContain('group-hover:block')
    expect(tip.className).toContain('group-focus-visible:block')
    expect(card.className).toContain('group')
    card.focus()
    expect(card).toHaveFocus()
    expect(tip).toBeInTheDocument() // still in the DOM and described by the card (display:none text is announced)
  })

  it('a click toggles the tip open, a second click, Escape or blur close it', async () => {
    renderMap([])
    const tip = screen.getByText('Completa el módulo 1 para desbloquear este módulo.')
    const card = tip.parentElement as HTMLElement
    await userEvent.click(card)
    expect(tip).toHaveAttribute('data-open', 'true')
    expect(tip.className).toContain('block')
    expect(tip.className).not.toContain('hidden')
    await userEvent.click(card)
    expect(tip).toHaveAttribute('data-open', 'false')
    await userEvent.click(card)
    await userEvent.keyboard('{Escape}')
    expect(tip).toHaveAttribute('data-open', 'false')
    await userEvent.click(card)
    expect(tip).toHaveAttribute('data-open', 'true')
    await userEvent.click(document.body) // blur
    expect(tip).toHaveAttribute('data-open', 'false')
  })

  it('finished modules stay open to repeat', async () => {
    const onOpen = vi.fn()
    renderMap(['board', 'movement'], modules, {}, onOpen)
    expect(cardButtons().map((b) => /Repasar/.test(b.textContent ?? ''))).toEqual([true, true, false])
    await userEvent.click(cardButtons()[1])
    expect(onOpen).toHaveBeenCalledWith('movement')
  })
})

describe('App', () => {
  beforeEach(() => void vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-MX'))

  it('shows the welcome screen with an empty store', async () => {
    render(<App store={memoryStore(null)} loadModules={async () => modules} />)
    expect(screen.getByPlaceholderText('Tu nombre')).toBeInTheDocument()
  })

  it('shows the map when valid progress exists', async () => {
    render(<App store={memoryStore(progress(['board']))} loadModules={async () => modules} />)
    await waitFor(() => expect(screen.getByRole('img', { name: '1 de 5 módulos completados' })).toBeInTheDocument())
  })

  it('locks the language selector while a lesson is open', async () => {
    render(<App store={memoryStore(progress([]))} loadModules={async () => modules} />)
    await userEvent.click((await screen.findAllByRole('button', { name: /Empezar/ }))[0])
    expect(screen.getByRole('button', { name: /^(Idioma: Español|Language: English)$/ })).toBeDisabled()
  })
})
