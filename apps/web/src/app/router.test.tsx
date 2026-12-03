import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ModuleInfo } from '../api/types'
import type { CallDeps } from '../call/useLiveCall'
import type { Progress, ProgressStore } from '../store/progress'
import { createAppRouter } from './router'

// The exam screen is irrelevant here: only the pathname is asserted.
vi.mock('../screens/Exam', () => ({ Exam: () => <div>exam</div> }))

const ids = ['board', 'movement', 'capture-check', 'mate-draw', 'opening']
const modules: ModuleInfo[] = ids.map((id) => ({ id, title: id, segments: 1, objectives: [] }))
const progress = (completed: string[]): Progress => ({ name: 'Ana', lang: 'es', tourSeen: true, completed, segmentByModule: {} })
const memoryStore = (p: Progress | null): ProgressStore => ({ load: () => p, save: () => {}, clear: () => {} })

function open(path: string, p: Progress | null, loadModules = async () => modules) {
  const router = createAppRouter({ store: memoryStore(p), loadModules }, [path])
  render(<RouterProvider router={router} />)
  return router
}

describe('router', () => {
  beforeEach(() => void vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-MX'))

  it('sends /modulos without progress to /', async () => {
    const r = open('/modulos', null)
    await waitFor(() => expect(r.state.location.pathname).toBe('/'))
  })
  it('sends / with progress to /modulos', async () => {
    const r = open('/', progress([]))
    await waitFor(() => expect(r.state.location.pathname).toBe('/modulos'))
  })
  it('sends a locked lesson to /modulos once modules load', async () => {
    const r = open('/leccion/mate-draw', progress([]))
    await waitFor(() => expect(r.state.location.pathname).toBe('/modulos'))
  })
  it('keeps an unlocked lesson', async () => {
    const r = open('/leccion/board', progress([]))
    await new Promise((res) => setTimeout(res, 20))
    expect(r.state.location.pathname).toBe('/leccion/board')
  })
  it('does not redirect while modules are loading', async () => {
    const r = open('/leccion/mate-draw', progress([]), () => new Promise<ModuleInfo[]>(() => {}))
    await new Promise((res) => setTimeout(res, 20))
    expect(r.state.location.pathname).toBe('/leccion/mate-draw')
  })
  it('shows the loading text on the map while modules load', async () => {
    const r = open('/modulos', progress([]), () => new Promise<ModuleInfo[]>(() => {}))
    await waitFor(() => expect(document.body).toHaveTextContent('Cargando…'))
    expect(r.state.location.pathname).toBe('/modulos')
  })
  it('closes /prueba until every module is completed', async () => {
    const r = open('/prueba', progress(ids.slice(0, 4)))
    await waitFor(() => expect(r.state.location.pathname).toBe('/modulos'))
  })
  it('opens /prueba when everything is completed', async () => {
    const r = open('/prueba', progress(ids))
    await new Promise((res) => setTimeout(res, 20))
    expect(r.state.location.pathname).toBe('/prueba')
  })
  it('renders the lesson call with the injected call deps', async () => {
    const callDeps = {
      startMicrophone: vi.fn(async () => {
        throw new Error('denied')
      }),
      fetchLiveToken: vi.fn(),
      createPlayer: vi.fn(),
      startLiveSession: vi.fn(),
    } as unknown as CallDeps
    const router = createAppRouter({ store: memoryStore(progress([])), loadModules: async () => modules, callDeps }, ['/leccion/board'])
    render(<RouterProvider router={router} />)
    const button = await screen.findByRole('button', { name: 'Llamar al tutor' })
    expect(screen.getByRole('heading', { name: 'board' })).toBeInTheDocument()
    expect(callDeps.startMicrophone).not.toHaveBeenCalled()
    await userEvent.click(button)
    await waitFor(() => expect(callDeps.startMicrophone).toHaveBeenCalledTimes(1))
    expect(callDeps.fetchLiveToken).not.toHaveBeenCalled()
  })
  it('sends unknown paths to /', async () => {
    const r = open('/nope', null)
    await waitFor(() => expect(r.state.location.pathname).toBe('/'))
  })
})
