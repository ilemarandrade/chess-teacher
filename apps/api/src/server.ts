import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { createApp } from './app'
import { createContentLoader } from './content/loader'
import { createBudget } from './live/budget'
import { createGeminiTokenIssuer } from './live/token-issuer'
import { createLangSmithSink } from './live/trace-sink'
import { createLessonLlm } from './llm'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
// The .env lives at the repo root, but npm runs the API from apps/api, so load it by path.
// In production the variables come from the host (Railway) and no file is needed.
dotenv.config({ path: path.join(repoRoot, '.env') })

const content = createContentLoader(path.join(repoRoot, 'content'))
const port = Number(process.env.PORT ?? 3001)

// Voice-to-voice lesson: only enabled when a Gemini key is configured.
const num = (value: string | undefined, fallback: number) => (value ? Number(value) : fallback)
const maxSessionSeconds = num(process.env.LIVE_MAX_SESSION_SECONDS, 600)
const model = process.env.LIVE_MODEL ?? 'gemini-4-live'
const apiVersion = process.env.LIVE_API_VERSION ?? 'v1beta'
const live = process.env.GEMINI_API_KEY
  ? {
      issuer: createGeminiTokenIssuer(process.env.GEMINI_API_KEY, {
        model,
        apiVersion,
        voiceName: process.env.LIVE_VOICE ?? 'Kore',
        maxSessionSeconds,
      }),
      budget: createBudget({
        perIpPerDay: num(process.env.LIVE_PER_IP_PER_DAY, 5),
        globalPerDay: num(process.env.LIVE_GLOBAL_PER_DAY, 100),
        cooldownMs: num(process.env.LIVE_COOLDOWN_SECONDS, 600) * 1000,
      }),
      maxSessionSeconds,
      model,
      apiVersion,
      sink: createLangSmithSink(),
    }
  : undefined

createApp({ llm: createLessonLlm(), content, live }).listen(port, () =>
  console.log(`API listening on http://localhost:${port}${live ? ' (live lesson enabled)' : ''}`),
)
