import { describe, expect, it } from 'vitest'
import { applyEvent, beginRequest, buildRequest, initialState, resumeChoice, type LessonState } from './session'

describe('lesson session (pure logic)', () => {
  it('accumulates streamed text and applies done', () => {
    let s = initialState('movement')
    s = applyEvent(s, { type: 'text', delta: 'Hola ' })
    s = applyEvent(s, { type: 'text', delta: 'mundo' })
    s = applyEvent(s, { type: 'done', segmentIdx: 0, phase: 'await_clear' })
    expect(s.lastNarration).toBe('Hola mundo')
    expect(s).toMatchObject({ segmentIdx: 0, phase: 'await_clear' })
  })

  it('keeps the board and clears it (and the narration) when a new narrate request begins', () => {
    let s = applyEvent(initialState('movement'), { type: 'board', fen: 'f', moves: [{ san: 'e4', say: 'Avanza.' }] })
    s = applyEvent(s, { type: 'text', delta: 'x' })
    expect(s.board).toEqual({ fen: 'f', moves: ['e4'] })
    s = beginRequest(s, 'narrate')
    expect(s.board).toBeUndefined()
    expect(s.lastNarration).toBe('')
  })

  it('does not clear the narration when the request is not a narrate (so "repeat" can replay it)', () => {
    let s = applyEvent(initialState('movement'), { type: 'text', delta: 'abc' })
    s = beginRequest(s, 'await_clear')
    expect(s.lastNarration).toBe('abc')
  })

  it('an error event keeps phase and segment', () => {
    let s: LessonState = { ...initialState('movement'), segmentIdx: 2, phase: 'narrate' }
    s = applyEvent(s, { type: 'error', message: 'boom' })
    expect(s).toMatchObject({ segmentIdx: 2, phase: 'narrate', error: 'boom' })
  })

  it('asks for a different explanation by sending what was just said (only while waiting for "clear")', () => {
    const s = { ...initialState('movement'), segmentIdx: 1, phase: 'await_clear' as const, lastNarration: 'Explicación vieja.' }
    expect(buildRequest(s, { lang: 'es', name: 'Ana' }, 'no entendí').previous).toBe('Explicación vieja.')
    expect(buildRequest({ ...s, phase: 'await_close' }, { lang: 'es', name: 'Ana' }, 'no').previous).toBeUndefined()
    expect(buildRequest({ ...s, lastNarration: 'x'.repeat(2000) }, { lang: 'es', name: 'Ana' }, 'a').previous).toHaveLength(1500)
  })

  it('builds the request for the next step', () => {
    const s = { ...initialState('movement'), segmentIdx: 1, phase: 'await_clear' as const }
    expect(buildRequest(s, { lang: 'es', name: 'Ana' }, 'sí')).toEqual({
      lang: 'es', name: 'Ana', moduleId: 'movement', segmentIdx: 1, phase: 'await_clear', userText: 'sí',
    })
  })

  it('understands the spoken answer to "resume or restart?"', () => {
    expect(resumeChoice('retomemos')).toBe('resume')
    expect(resumeChoice('continue please')).toBe('resume')
    expect(resumeChoice('desde el inicio')).toBe('restart')
    expect(resumeChoice('start over')).toBe('restart')
    expect(resumeChoice('')).toBeNull()
    expect(resumeChoice('no sé')).toBeNull()
  })
})
