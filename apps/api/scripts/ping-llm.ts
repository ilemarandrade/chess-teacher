// Manual check (needs a real key): npx tsx --env-file=../../.env scripts/ping-llm.ts
// With LANGSMITH_TRACING=true the two calls show up as traces in LangSmith.
import { createLessonLlm } from '../src/llm'

const llm = createLessonLlm()
console.log('classify:', await llm.classify('sí, claro', 'clear', 'es'))
let out = ''
for await (const c of llm.stream('Reply in one short sentence.', 'Say hello to a chess student.')) out += c
console.log('stream:', out)
