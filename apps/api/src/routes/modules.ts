import { Router } from 'express'
import { z } from 'zod'
import type { createContentLoader } from '../content/loader'

// GET /api/modules?lang= → light list for the module map (no segment text).
export function modulesRouter(content: ReturnType<typeof createContentLoader>) {
  const router = Router()
  router.get('/modules', (req, res) => {
    const lang = z.enum(['es', 'en']).safeParse(req.query.lang)
    if (!lang.success) return void res.status(400).json({ error: 'invalid lang' })
    res.json({
      modules: content.loadModules(lang.data).map((m) => ({
        id: m.id,
        title: m.title,
        segments: m.segments.length,
        objectives: m.objectives,
      })),
    })
  })
  return router
}
