/**
 * Splits streamed text into sentences that can be spoken right away.
 * A sentence ends at . ! ? … or a newline; whatever is not finished yet is
 * returned as `rest` so the caller can keep appending to it.
 */
export function splitSentences(buffer: string): { sentences: string[]; rest: string } {
  const sentences: string[] = []
  let current = ''
  for (const ch of buffer) {
    if (ch === '\n') {
      if (current.trim()) sentences.push(current.trim())
      current = ''
    } else {
      current += ch
      if ('.!?…'.includes(ch)) {
        sentences.push(current.trim())
        current = ''
      }
    }
  }
  return { sentences, rest: current.trimStart() }
}
