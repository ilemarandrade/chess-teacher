import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { createApp } from './app'
import { createContentLoader } from './content/loader'
import { createLessonLlm } from './llm'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../../..')
// The .env lives at the repo root, but npm runs the API from apps/api, so load it by path.
// In production the variables come from the host (Railway) and no file is needed.
dotenv.config({ path: path.join(repoRoot, '.env') })

const content = createContentLoader(path.join(repoRoot, 'content'))
const port = Number(process.env.PORT ?? 3001)
createApp({ llm: createLessonLlm(), content }).listen(port, () =>
  console.log(`API listening on http://localhost:${port}`),
)
