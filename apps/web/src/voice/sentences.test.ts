import { describe, expect, it } from 'vitest'
import { splitSentences } from './sentences'

describe('splitSentences', () => {
  it('returns complete sentences and keeps the unfinished rest', () => {
    expect(splitSentences('Hola. Esto es ¿una? Prue')).toEqual({
      sentences: ['Hola.', 'Esto es ¿una?'],
      rest: 'Prue',
    })
  })

  it('treats newlines as boundaries and returns everything as rest when no end found', () => {
    expect(splitSentences('uno\ndos')).toEqual({ sentences: ['uno'], rest: 'dos' })
    expect(splitSentences('sin final')).toEqual({ sentences: [], rest: 'sin final' })
  })
})
