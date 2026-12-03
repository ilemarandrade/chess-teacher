import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'

// App factory. Kept separate from server.ts so tests can build the app
// without opening a port. Later tasks mount the lesson / exam / modules
// routers here.
export function createApp(): express.Express {
  const app = express()
  app.use(cors()) // open in v1; restrict to the web origin before sharing the demo
  app.use(express.json())
  app.use(rateLimit({ windowMs: 60_000, limit: 60 })) // cost guard: 60 req/min per IP
  app.get('/health', (_req, res) => {
    res.json({ ok: true })
  })
  return app
}
