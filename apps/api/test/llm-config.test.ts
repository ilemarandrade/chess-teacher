import { describe, expect, it, vi } from 'vitest'

const ctor = vi.fn()
vi.mock('@langchain/openai', () => ({ ChatOpenAI: class { constructor(opts: unknown) { ctor(opts) } } }))

describe('LLM resilience config', () => {
  it('uses a request timeout and at most one retry so a failing LLM fails fast', async () => {
    const { createLessonLlm } = await import('../src/llm')
    createLessonLlm({ OPENAI_API_KEY: 'sk-test' })
    expect(ctor).toHaveBeenCalledWith(expect.objectContaining({ timeout: 20_000, maxRetries: 1 }))
  })

  it('does not force a temperature (some models reject anything but their default)', async () => {
    const { createLessonLlm } = await import('../src/llm')
    createLessonLlm({ OPENAI_API_KEY: 'sk-test' })
    expect(ctor.mock.calls.at(-1)![0]).not.toHaveProperty('temperature')
  })
})
