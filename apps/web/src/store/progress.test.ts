import { beforeEach, describe, expect, it } from 'vitest'
import { completeModule, createLocalStorageStore, type Progress } from './progress'

const valid: Progress = {
  name: 'Ana',
  lang: 'es',
  tourSeen: false,
  completed: ['board'],
  segmentByModule: { movement: 2 },
}

beforeEach(() => localStorage.clear())

describe('localStorage progress store', () => {
  it('returns null when nothing is stored', () => {
    expect(createLocalStorageStore().load()).toBeNull()
  })

  it('round-trips a valid progress', () => {
    const store = createLocalStorageStore()
    store.save(valid)
    expect(store.load()).toEqual(valid)
  })

  it('keeps a chosen voice, and old data without one is still valid', () => {
    const store = createLocalStorageStore()
    store.save({ ...valid, voiceName: 'Paulina' })
    expect(store.load()?.voiceName).toBe('Paulina')
    store.save(valid)
    expect(store.load()).toEqual(valid)
  })

  it('returns null for corrupt JSON', () => {
    localStorage.setItem('chess-teacher:v1', '{bad')
    expect(createLocalStorageStore().load()).toBeNull()
  })

  it('returns null when the name is only spaces', () => {
    localStorage.setItem('chess-teacher:v1', JSON.stringify({ ...valid, name: '   ' }))
    expect(createLocalStorageStore().load()).toBeNull()
  })

  it('returns null when the shape is wrong', () => {
    localStorage.setItem('chess-teacher:v1', JSON.stringify({ ...valid, completed: 'board' }))
    expect(createLocalStorageStore().load()).toBeNull()
  })

  it('clear removes the data', () => {
    const store = createLocalStorageStore()
    store.save(valid)
    store.clear()
    expect(store.load()).toBeNull()
  })
})

describe('completeModule', () => {
  it('adds the id once and drops its segment entry', () => {
    const p: Progress = { ...valid, completed: [], segmentByModule: { movement: 2, board: 1 } }
    const done = completeModule(p, 'movement')
    expect(done.completed).toEqual(['movement'])
    expect(done.segmentByModule).toEqual({ board: 1 })
    expect(completeModule(done, 'movement')).toEqual(done)
    expect(p.completed).toEqual([])
  })
})
