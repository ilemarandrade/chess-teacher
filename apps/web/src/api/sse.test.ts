import { describe, expect, it } from 'vitest'
import { parseSse } from './sse'

function streamOf(...chunks: string[]) {
  const enc = new TextEncoder()
  return new ReadableStream<Uint8Array>({
    start(c) {
      chunks.forEach((x) => c.enqueue(enc.encode(x)))
      c.close()
    },
  })
}

describe('parseSse', () => {
  it('reassembles an event split across chunks', async () => {
    const out = []
    for await (const e of parseSse(streamOf('data: {"type":"te', 'xt","delta":"hi"}\n\n'))) out.push(e)
    expect(out).toEqual([{ type: 'text', delta: 'hi' }])
  })

  it('yields several events from one chunk', async () => {
    const out = []
    const body = 'data: {"type":"text","delta":"a"}\n\ndata: {"type":"done","segmentIdx":0,"phase":"narrate"}\n\n'
    for await (const e of parseSse(streamOf(body))) out.push(e)
    expect(out).toHaveLength(2)
    expect(out[1]).toEqual({ type: 'done', segmentIdx: 0, phase: 'narrate' })
  })
})
