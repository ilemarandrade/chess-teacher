import path from 'node:path'
import { fileURLToPath } from 'node:url'
import 'dotenv/config'
import { createApp } from './app'
import { createContentLoader } from './content/loader'
import { createLessonLlm } from './llm'

const here = path.dirname(fileURLToPath(import.meta.url))
const content = createContentLoader(path.resolve(here, '../../../content'))
const port = Number(process.env.PORT ?? 3001)
createApp({ llm: createLessonLlm(), content }).listen(port, () =>
  console.log(`API listening on http://localhost:${port}`),
)
