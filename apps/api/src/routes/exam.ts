import { Router } from 'express'
import { z } from 'zod'
import type { createContentLoader } from '../content/loader'

const PASS_PERCENT = 70
const Lang = z.enum(['es', 'en'])

// The exam is graded here so the correct answers never reach the browser.
//   GET  /api/exam?lang=      → questions WITHOUT `answer`
//   POST /api/exam/grade      → { correct, total, percent, passed, results[] }
export function examRouter(content: ReturnType<typeof createContentLoader>) {
  const router = Router()

  router.get('/exam', (req, res) => {
    const lang = Lang.safeParse(req.query.lang)
    if (!lang.success) return void res.status(400).json({ error: 'invalid lang' })
    const questions = content.loadExam(lang.data).map(({ answer: _answer, ...publicQuestion }) => publicQuestion)
    res.json({ questions })
  })

  router.post('/exam/grade', (req, res) => {
    const body = z.object({ lang: Lang, answers: z.array(z.number().int()) }).safeParse(req.body)
    if (!body.success) return void res.status(400).json({ error: 'invalid body' })
    const exam = content.loadExam(body.data.lang)
    const { answers } = body.data
    if (answers.length !== exam.length) return void res.status(400).json({ error: 'wrong number of answers' })
    if (answers.some((a, i) => a < 0 || a >= exam[i].options.length))
      return void res.status(400).json({ error: 'answer out of range' })

    const results = exam.map((q, i) => ({ id: q.id, correct: answers[i] === q.answer }))
    const correct = results.filter((r) => r.correct).length
    const percent = Math.round((correct / exam.length) * 100)
    res.json({ correct, total: exam.length, percent, passed: percent >= PASS_PERCENT, results })
  })
  return router
}
