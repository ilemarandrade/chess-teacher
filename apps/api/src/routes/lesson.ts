import { Router } from 'express'
import { z } from 'zod'
import type { createContentLoader } from '../content/loader'
import { runLessonStep } from '../lesson/graph'
import type { LessonLlm } from '../llm'

const Body = z.object({
  lang: z.enum(['es', 'en']),
  name: z.string().trim().min(1).max(60),
  moduleId: z.string().min(1),
  segmentIdx: z.number().int().min(0),
  phase: z.enum(['greet', 'narrate', 'await_clear', 'await_close', 'interrupt']),
  userText: z.string().max(500).optional(),
  resume: z.enum(['greet', 'narrate']).optional(),
  previous: z.string().max(1500).optional(),
})

// POST /api/lesson/step → runs one step of the lesson graph and streams the
// resulting events as Server-Sent Events (`data: <json>\n\n`).
export function lessonRouter(llm: LessonLlm, content: ReturnType<typeof createContentLoader>) {
  const router = Router()
  router.post('/lesson/step', async (req, res) => {
    const parsed = Body.safeParse(req.body)
    if (!parsed.success) return void res.status(400).json({ error: 'invalid body' })
    const body = parsed.data
    const module = content.loadModule(body.lang, body.moduleId)
    if (!module) return void res.status(400).json({ error: 'unknown module' })
    if (body.segmentIdx >= module.segments.length) return void res.status(400).json({ error: 'segmentIdx out of range' })

    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.flushHeaders()
    let closed = false
    res.on('close', () => (closed = true)) // user interrupted / navigated away
    for await (const event of runLessonStep(body, { llm, module })) {
      if (closed) break
      res.write(`data: ${JSON.stringify(event)}\n\n`)
    }
    res.end()
  })
  return router
}
