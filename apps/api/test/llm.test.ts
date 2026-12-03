import { describe, expect, it } from 'vitest'
import { createLessonLlm } from '../src/llm'

describe('createLessonLlm', () => {
  it('fails clearly when OPENAI_API_KEY is missing', () => {
    expect(() => createLessonLlm({})).toThrow(/OPENAI_API_KEY/)
  })

  it('returns stream and classify without touching the network', () => {
    const llm = createLessonLlm({ OPENAI_API_KEY: 'sk-test' })
    expect(typeof llm.stream).toBe('function')
    expect(typeof llm.classify).toBe('function')
  })
})
