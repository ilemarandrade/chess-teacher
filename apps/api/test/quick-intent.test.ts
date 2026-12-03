import { describe, expect, it } from 'vitest'
import { quickIntent } from '../src/lesson/quick-intent'

describe('quickIntent (answer to a check-in question)', () => {
  it.each([
    ['sí', 'yes'],
    ['Sí, claro.', 'yes'],
    ['ok', 'yes'],
    ['yes', 'yes'],
    ['got it', 'yes'],
    ['no', 'no'],
    ['no entendí', 'no'],
    ['No entiendo', 'no'],
    ["I didn't understand", 'no'],
    ['repite', 'repeat'],
    ['otra vez', 'repeat'],
    ['say it again', 'repeat'],
    ['explícamelo con otras palabras', 'rephrase'],
    ['explícalo de nuevo en otras palabras', 'rephrase'],
    ['de otra forma', 'rephrase'],
    ['más simple por favor', 'rephrase'],
    ['explain it differently', 'rephrase'],
  ] as const)('"%s" → %s', (text, intent) => {
    expect(quickIntent(text, 'clear')).toBe(intent)
  })

  it.each(['me gustó mucho', '¿por qué el alfil va en diagonal?', '', 'explícamelo otra vez', 'no entendí lo del peón'])(
    '"%s" is left to the LLM',
    (text) => {
      expect(quickIntent(text, 'clear')).toBeNull()
    },
  )

  it('never reads "no entendí" as yes', () => {
    expect(quickIntent('no entendí', 'clear')).not.toBe('yes')
  })

  it('on the closing question: no = no questions, yes = I have one, "claro" is not a question', () => {
    expect(quickIntent('no', 'close')).toBe('no')
    expect(quickIntent('no gracias', 'close')).toBe('no')
    expect(quickIntent('ninguna', 'close')).toBe('no')
    expect(quickIntent('sí', 'close')).toBe('yes')
    expect(quickIntent('entendido', 'close')).toBeNull()
  })
})
