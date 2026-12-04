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

  it('shows title, objectives joined with a dot and the lesson count', () => {
    render(<ModuleMap lang="es" modules={withObjectives} progress={progress([])} onOpen={noop} onExam={noop} />)
    expect(screen.getByText('Módulo board')).toBeInTheDocument()
    expect(screen.getByText('Tablero · Casillas')).toBeInTheDocument()
    expect(screen.getAllByText('3 lecciones')).toHaveLength(5)
  })

  it('keeps the exam locked with 4 of 5 done and says 1 module is missing', () => {
    render(<ModuleMap lang="es" modules={modules} progress={progress(modules.slice(0, 4).map((m) => m.id))} onOpen={noop} onExam={noop} />)
    expect(screen.getByRole('img', { name: '4 de 5 módulos completados' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hacer la prueba' })).toBeDisabled()
    expect(screen.getByText('Completa 1 módulo más para habilitar la prueba')).toBeInTheDocument()
  })

  const cardButtons = () => screen.getAllByRole('button', { name: /Empezar|Repasar/ })

  it('only the first module is open at the start; the rest wait for the previous one', () => {
    const { container } = render(<ModuleMap lang="es" modules={modules} progress={progress([])} onOpen={noop} onExam={noop} />)
    expect(cardButtons()).toHaveLength(1)
    expect(cardButtons()[0]).toHaveTextContent('Empezar')
    expect(screen.queryByText('En curso')).toBeNull()
    expect(container.querySelectorAll('[aria-disabled="true"]')).toHaveLength(4)
    expect(screen.getByText('Completa el módulo 1 para desbloquear este módulo.')).toBeInTheDocument()
    expect(screen.getByText('Completa el módulo 4 para desbloquear este módulo.')).toBeInTheDocument()
  })

  it('open cards are a single button with no block element inside; locked cards are named groups with a locked label', () => {
    const { container } = render(<ModuleMap lang="es" modules={modules} progress={progress([])} onOpen={noop} onExam={noop} />)
    expect(container.querySelectorAll('button div, button section, button p')).toHaveLength(0)
    const groups = screen.getAllByRole('group')
    expect(groups).toHaveLength(4)
    expect(groups[0]).toHaveAttribute('aria-disabled', 'true')
    expect(groups[0]).toHaveTextContent('Bloqueado')
  })

  it('disables the exam button when there are no modules', () => {
    render(<ModuleMap lang="es" modules={[]} progress={progress([])} onOpen={noop} onExam={noop} />)
    expect(screen.getByRole('button', { name: 'Hacer la prueba' })).toBeDisabled()
  })

  it('finishing a module opens the next one, and finished modules stay open to repeat', async () => {
    const onOpen = vi.fn()
    render(<ModuleMap lang="es" modules={modules} progress={progress(['board', 'movement'])} onOpen={onOpen} onExam={noop} />)
    expect(cardButtons().map((b) => /Repasar/.test(b.textContent ?? ''))).toEqual([true, true, false])
    expect(cardButtons()[2]).toHaveTextContent('Empezar')
    await userEvent.click(cardButtons()[1])
    expect(onOpen).toHaveBeenCalledWith('movement')
  })

  it('shows the saved exam result', () => {
    render(
      <ModuleMap
        lang="es"
        modules={modules}
        progress={{ ...progress(modules.map((m) => m.id)), examResult: { percent: 80, passed: true, at: 'x' } }}
        onOpen={noop}
        onExam={noop}
      />,
    )
    expect(screen.getByText('80 % — ¡Aprobaste!')).toBeInTheDocument()
  })

  it('unlocks the exam when all 5 are done', () => {
    render(<ModuleMap lang="es" modules={modules} progress={progress(modules.map((m) => m.id))} onOpen={noop} onExam={noop} />)
    expect(screen.getByRole('button', { name: 'Hacer la prueba' })).toBeEnabled()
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
    expect(screen.getByRole('button', { name: /^(Español|English)$/ })).toBeDisabled()
  })
})
