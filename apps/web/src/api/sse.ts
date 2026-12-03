import type { LessonEvent } from './types'

/** Parses a Server-Sent-Events body (`data: <json>\n\n`) into events. */
export async function* parseSse(stream: ReadableStream<Uint8Array>): AsyncGenerator<LessonEvent> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let end: number
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      if (block.startsWith('data: ')) yield JSON.parse(block.slice(6)) as LessonEvent
    }
  }
}
