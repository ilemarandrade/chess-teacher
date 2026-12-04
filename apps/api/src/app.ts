import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import type { createContentLoader } from './content/loader'
import type { LessonLlm } from './llm'
import { examRouter } from './routes/exam'
import { liveRouter, type LiveDeps } from './routes/live'
import { traceRouter } from './routes/trace'
import { lessonRouter } from './routes/lesson'
import { modulesRouter } from './routes/modules'

export interface AppDeps {
  llm: LessonLlm
  content: ReturnType<typeof createContentLoader>
  /** Voice-to-voice lesson (Gemini Live). Mounted only when configured. */
  live?: LiveDeps
}

// App factory. Kept separate from server.ts so tests can build the app
// without opening a port. Routes are mounted only when their dependencies
// are given (tests of /health need no LLM).
export function createApp(deps?: AppDeps): express.Express {
  const app = express()
  app.set('trust proxy', 1) // behind Railway's proxy: rate-limit by the real client IP, not the proxy's
  app.use(cors()) // open in v1; restrict to the web origin before sharing the demo
  app.use(express.json())
  app.use(rateLimit({ windowMs: 60_000, limit: 60 })) // cost guard: 60 req/min per IP
  app.get('/health', (_req, res) => {
    res.json({ ok: true })
  })
  if (deps) app.use('/api', lessonRouter(deps.llm, deps.content), examRouter(deps.content), modulesRouter(deps.content))
  if (deps?.live) app.use('/api', liveRouter(deps.live, deps.content))
  if (deps?.live?.sink) app.use('/api', traceRouter(deps.live.sink, deps.live.budget))
  return app
}
