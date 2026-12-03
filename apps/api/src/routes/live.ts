import { Router } from 'express'
import { z } from 'zod'
import type { createContentLoader } from '../content/loader'
import type { Budget } from '../live/budget'
import { buildTutorInstructions, publicSegments } from '../live/config'
import type { TokenIssuer } from '../live/token-issuer'
import type { TraceSink } from '../live/trace-sink'

const Body = z.object({
  lang: z.enum(['es', 'en']),
  name: z.string().trim().min(1).max(60),
  moduleId: z.string().min(1),
})

export interface LiveDeps {
  issuer: TokenIssuer
  budget: Budget
  maxSessionSeconds: number
  model: string
  apiVersion?: string
  /** Where the browser's trace events go (LangSmith). */
  sink?: TraceSink
}

// POST /api/live/token → a one-session Gemini credential locked to this module's tutor
// instructions, plus the public demo data the browser needs to validate `move`.
export function liveRouter(live: LiveDeps, content: ReturnType<typeof createContentLoader>) {
  const router = Router()
  router.post('/live/token', async (req, res) => {
    const parsed = Body.safeParse(req.body)
    if (!parsed.success) return void res.status(400).json({ error: 'invalid body' })
    const { lang, name, moduleId } = parsed.data
    const module = content.loadModule(lang, moduleId)
    if (!module) return void res.status(400).json({ error: 'unknown module' })

    const allowed = live.budget.tryIssue(req.ip ?? 'unknown')
    if (!allowed.ok) return void res.status(429).json({ error: 'limit', reason: allowed.reason })

    try {
      const { token, expiresAt } = await live.issuer.issue({ instructions: buildTutorInstructions(module, lang, name), lang })
      res.json({
        token,
        expiresAt,
        model: live.model,
        apiVersion: live.apiVersion ?? 'v1beta',
        maxSessionSeconds: live.maxSessionSeconds,
        segments: publicSegments(module),
      })
    } catch (err) {
      console.error('live token failed', err instanceof Error ? err.message : err)
      res.status(502).json({ error: 'could not start the call' }) // never echo provider details
    }
  })
  return router
}
