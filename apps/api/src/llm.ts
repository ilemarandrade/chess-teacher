import { ChatOpenAI } from '@langchain/openai'
import { z } from 'zod'
import type { Lang } from './content/types'

// What the user meant by a spoken answer.
//  - yes / no: plain answers to "¿quedó claro?" or "¿tienes preguntas?"
//  - repeat:   "repite eso", "otra vez"
//  - question: anything that asks something about chess
export type Intent = 'yes' | 'no' | 'repeat' | 'question'

// The ONLY thing the lesson graph knows about the model. Tests inject a fake
// of this interface, so the graph never needs the network.
export interface LessonLlm {
  /** Streams text chunks for a free-form reply (narration, clarification, answer). */
  stream(system: string, user: string): AsyncIterable<string>
  /** Classifies the user's spoken reply. `context` says which question was just asked. */
  classify(userText: string, context: 'clear' | 'close', lang: Lang): Promise<Intent>
}

const IntentSchema = z.object({ intent: z.enum(['yes', 'no', 'repeat', 'question']) })

const CLASSIFY_PROMPT = (context: 'clear' | 'close', lang: Lang) =>
  [
    `The tutor just asked the student: ${
      context === 'clear' ? '"Was that clear?"' : '"Do you have any questions?"'
    }. The student answered in ${lang === 'es' ? 'Spanish' : 'English'}.`,
    'Classify the answer as exactly one intent:',
    'yes = affirmative ("yes", "sí", "claro", "got it")',
    'no = negative ("no", "not really", "no entendí")',
    'repeat = asks to hear it again',
    'question = asks something about chess',
    context === 'clear'
      ? 'Here "yes" means it was clear and "no" means it was NOT clear.'
      : 'Here "no" means no questions and "yes" means they do have a question.',
  ].join('\n')

export function createLessonLlm(env: Record<string, string | undefined> = process.env): LessonLlm {
  if (!env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not set (see .env.example)')

  // LangSmith traces appear automatically when LANGSMITH_TRACING=true is set.
  const model = new ChatOpenAI({
    model: env.OPENAI_MODEL ?? 'gpt-4o-mini',
    temperature: 0.3,
    timeout: 20_000, // fail fast: the client shows Retry instead of hanging
    maxRetries: 1,
    apiKey: env.OPENAI_API_KEY,
  })

  return {
    async *stream(system, user) {
      for await (const chunk of await model.stream([
        ['system', system],
        ['human', user],
      ])) {
        if (typeof chunk.content === 'string' && chunk.content) yield chunk.content
      }
    },
    async classify(userText, context, lang) {
      const { intent } = await model
        .withStructuredOutput(IntentSchema)
        .invoke([
          ['system', CLASSIFY_PROMPT(context, lang)],
          ['human', userText],
        ])
      return intent
    },
  }
}
