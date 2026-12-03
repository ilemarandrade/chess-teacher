import { describe, expect, it } from 'vitest'
import type { ModuleInfo } from '../api/types'
import { allCompleted, isLocked } from './unlock'

const modules: ModuleInfo[] = ['a', 'b', 'c'].map((id) => ({ id, title: id, segments: 1, objectives: [] }))

describe('isLocked', () => {
  it('never locks the first module', () => expect(isLocked(modules, [], 'a')).toBe(false))
  it('locks b until a is completed', () => {
    expect(isLocked(modules, [], 'b')).toBe(true)
    expect(isLocked(modules, ['a'], 'b')).toBe(false)
  })
  it('keeps a completed module open even if the previous one is not', () =>
    expect(isLocked(modules, ['c'], 'c')).toBe(false))
  it('locks unknown ids', () => expect(isLocked(modules, ['a', 'b', 'c'], 'zzz')).toBe(true))
})

describe('allCompleted', () => {
  it('is true only when every module is completed', () => {
    expect(allCompleted(modules, ['a', 'b'])).toBe(false)
    expect(allCompleted(modules, ['a', 'b', 'c'])).toBe(true)
  })
  it('is false for an empty list', () => expect(allCompleted([], [])).toBe(false))
})
