import { beforeEach, describe, expect, it } from 'vitest'
import { createLocalStorageStore, type Progress } from './progress'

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
