import { render, waitFor } from '@testing-library/react'
import { RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ModuleInfo } from '../api/types'
import type { Progress, ProgressStore } from '../store/progress'
import { createAppRouter } from './router'

// Heavy turn-based screens are irrelevant here: only the pathname is asserted.
vi.mock('../lesson/Lesson', () => ({ Lesson: () => <div>lesson</div> }))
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
  it('sends unknown paths to /', async () => {
    const r = open('/nope', null)
    await waitFor(() => expect(r.state.location.pathname).toBe('/'))
  })
})
