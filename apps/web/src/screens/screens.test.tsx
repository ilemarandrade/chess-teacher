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
    await userEvent.type(screen.getByPlaceholderText('Escribe tu nombre'), '   ')
    expect(screen.getByRole('button', { name: 'Comenzar' })).toBeDisabled()
  })

  it('calls onStart with the trimmed name', async () => {
    const onStart = vi.fn()
    render(<Welcome lang="es" onStart={onStart} />)
    await userEvent.type(screen.getByPlaceholderText('Escribe tu nombre'), ' Ana ')
    await userEvent.click(screen.getByRole('button', { name: 'Comenzar' }))
    expect(onStart).toHaveBeenCalledWith('Ana')
  })

  it('renders the title, a labelled name field and a hidden decorative piece row', () => {
    const { container } = render(<Welcome lang="es" onStart={() => {}} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Bienvenido al curso de ajedrez' })).toBeInTheDocument()
    expect(screen.getByLabelText('Tu nombre')).toBe(screen.getByPlaceholderText('Escribe tu nombre'))
    const motif = container.querySelector('[aria-hidden="true"]')
    expect(motif).not.toBeNull()
    expect(motif).toHaveTextContent('♟♞♝♜♛♚')
  })
})

describe('ModuleMap', () => {
  const noop = () => {}
  it('keeps the exam locked with 4 of 5 done and says 1 module is missing', () => {
    render(<ModuleMap lang="es" modules={modules} progress={progress(modules.slice(0, 4).map((m) => m.id))} onOpen={noop} onExam={noop} />)
    expect(screen.getByText('4 de 5 módulos')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hacer la prueba' })).toBeDisabled()
    expect(screen.getByText('Completa 1 módulo más para habilitar la prueba')).toBeInTheDocument()
  })

  const enabledOpens = () => screen.getAllByRole('button', { name: 'Abrir' }).map((b) => !(b as HTMLButtonElement).disabled)

  it('only the first module is open at the start; the rest wait for the previous one', () => {
    render(<ModuleMap lang="es" modules={modules} progress={progress([])} onOpen={noop} onExam={noop} />)
    expect(enabledOpens()).toEqual([true, false, false, false, false])
    expect(screen.getAllByText('Completa el módulo anterior')).toHaveLength(4)
  })

  it('finishing a module opens the next one, and finished modules stay open to repeat', () => {
    render(<ModuleMap lang="es" modules={modules} progress={progress(['board', 'movement'])} onOpen={noop} onExam={noop} />)
    expect(enabledOpens()).toEqual([true, true, true, false, false])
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
    expect(screen.getByPlaceholderText('Escribe tu nombre')).toBeInTheDocument()
  })

  it('shows the map when valid progress exists', async () => {
    render(<App store={memoryStore(progress(['board']))} loadModules={async () => modules} />)
    await waitFor(() => expect(screen.getByText('1 de 5 módulos')).toBeInTheDocument())
  })

  it('locks the language selector while a lesson is open', async () => {
    render(<App store={memoryStore(progress([]))} loadModules={async () => modules} />)
    await userEvent.click((await screen.findAllByRole('button', { name: 'Abrir' }))[0])
    expect(screen.getByRole('combobox')).toBeDisabled()
  })
})
