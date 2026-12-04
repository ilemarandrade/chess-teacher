import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ModuleInfo } from '../api/types'
import type { LiveSessionDeps } from '../live/session'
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
  it('sends /tour without progress to /', async () => {
    const r = open('/tour', null)
    await waitFor(() => expect(r.state.location.pathname).toBe('/'))
  })
  it('Welcome start goes to /tour and finishing the tour goes to /modulos', async () => {
    let saved: Progress | null = null
    const store: ProgressStore = { load: () => saved, save: (p) => void (saved = p), clear: () => {} }
    const startMeter = vi.fn(async () => ({ stop: vi.fn() }))
    const router = createAppRouter({ store, loadModules: async () => modules, startMeter }, ['/'])
    render(<RouterProvider router={router} />)
    await userEvent.type(screen.getByLabelText('¿Cómo te llamas?'), 'Ana')
    await userEvent.click(screen.getByRole('button', { name: 'Comenzar' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/tour'))
    expect(router.state.historyAction).toBe('REPLACE') // `/` is not kept in history
    await userEvent.click(screen.getByRole('button', { name: 'Saltar tour' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/modulos'))
    expect((saved as Progress | null)?.tourSeen).toBe(true)
  })
  it('an existing account with tourSeen false visiting / ends at /modulos', async () => {
    const r = open('/', { ...progress([]), tourSeen: false })
    await waitFor(() => expect(r.state.location.pathname).toBe('/modulos'))
  })
  it('the header Help button opens /tour', async () => {
    const r = open('/modulos', progress([]))
    await userEvent.click(await screen.findByRole('button', { name: 'Ayuda' }))
    await waitFor(() => expect(r.state.location.pathname).toBe('/tour'))
  })
  it('hides the header Help button during a lesson', async () => {
    open('/leccion/board', progress([]))
    await screen.findByRole('button', { name: 'Llamar al tutor' })
    expect(screen.queryByRole('button', { name: 'Ayuda' })).not.toBeInTheDocument()
  })
  it('a rejected module load shows an error with Retry on the map, and Retry reloads', async () => {
    const loadModules = vi.fn<() => Promise<ModuleInfo[]>>().mockRejectedValueOnce(new Error('down')).mockResolvedValue(modules)
    open('/modulos', progress([]), loadModules)
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los módulos.')
    expect(document.body).not.toHaveTextContent('0 de 0')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('0 de 5 módulos completados')).toBeInTheDocument()
    expect(loadModules).toHaveBeenCalledTimes(2)
  })
  it('does not redirect a lesson or the exam while the module load is in error', async () => {
    const r = open('/leccion/mate-draw', progress([]), async () => {
      throw new Error('down')
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los módulos.')
    expect(r.state.location.pathname).toBe('/leccion/mate-draw')
  })
  it('sends unknown paths to / (/tour is a real route now)', async () => {
    const r = open('/nope', null)
    await waitFor(() => expect(r.state.location.pathname).toBe('/'))
  })

  describe('module completion', () => {
    const token = { token: 't', expiresAt: '', model: 'm', apiVersion: 'v1alpha', maxSessionSeconds: 900, segments: [{ index: 0 }] }

    function openCall() {
      let session: LiveSessionDeps | undefined
      const handle = { hangUp: vi.fn(), sendAudio: vi.fn() }
      const callDeps = {
        startMicrophone: vi.fn(async () => ({ stop: vi.fn() })),
        fetchLiveToken: vi.fn(async () => token),
        createPlayer: vi.fn(() => ({ play: vi.fn(), stopNow: vi.fn(), close: vi.fn() })),
        startLiveSession: vi.fn((d: LiveSessionDeps) => {
          session = d
          handle.hangUp.mockImplementation(() => d.onClosed('hangup'))
          return handle
        }),
      } as unknown as CallDeps
      const save = vi.fn()
      const store: ProgressStore = { load: () => progress([]), save, clear: () => {} }
      const router = createAppRouter({ store, loadModules: async () => modules, callDeps }, ['/leccion/board'])
      render(<RouterProvider router={router} />)
      return { router, save, session: () => session!, callDeps }
    }

    async function connect(t: ReturnType<typeof openCall>) {
      await userEvent.click(await screen.findByRole('button', { name: 'Llamar al tutor' }))
      await waitFor(() => expect(t.callDeps.startLiveSession).toHaveBeenCalled())
    }

    it('a finished call completes the module once and next goes to the next lesson', async () => {
      const t = openCall()
      await connect(t)
      act(() => t.session().onClosed('finished'))
      expect(await screen.findByRole('heading', { name: 'Módulo 1 completado' })).toBeInTheDocument()
      const saved = t.save.mock.calls.map((c) => c[0] as Progress).filter((p) => p.completed.includes('board'))
      expect(saved).toHaveLength(1)
      await userEvent.click(screen.getByRole('button', { name: 'Siguiente módulo' }))
      await waitFor(() => expect(t.router.state.location.pathname).toBe('/leccion/movement'))
    })

    it.each(['off_topic_limit', 'time_limit', 'error'] as const)('a %s end does not complete the module', async (reason) => {
      const t = openCall()
      await connect(t)
      act(() => t.session().onClosed(reason))
      await screen.findByRole('alert')
      expect(t.save.mock.calls.some((c) => (c[0] as Progress).completed.includes('board'))).toBe(false)
    })

    it('a manual hang up does not complete the module', async () => {
      const t = openCall()
      await connect(t)
      act(() => t.session().onCaption('tutor', 'Hola'))
      await userEvent.click(screen.getByRole('button', { name: 'Colgar' }))
      await waitFor(() => expect(t.router.state.location.pathname).toBe('/modulos'))
      expect(t.save.mock.calls.some((c) => (c[0] as Progress).completed.includes('board'))).toBe(false)
    })
  })
})
