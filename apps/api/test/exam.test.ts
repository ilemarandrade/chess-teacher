import path from 'node:path'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { createContentLoader } from '../src/content/loader'
import type { LessonLlm } from '../src/llm'

const llm = {} as LessonLlm // exam never calls the LLM
const content = createContentLoader(path.join(__dirname, '../../../content'))
const app = createApp({ llm, content })
const exam = content.loadExam('es')
const correct = exam.map((q) => q.answer)
// answers where only the first `n` are right
const withCorrect = (n: number) => exam.map((q, i) => (i < n ? q.answer : (q.answer + 1) % q.options.length))
const grade = (answers: number[]) => request(app).post('/api/exam/grade').send({ lang: 'es', answers })

describe('exam', () => {
  it('GET never exposes the correct answers', async () => {
    const res = await request(app).get('/api/exam?lang=es')
    expect(res.status).toBe(200)
    expect(res.body.questions).toHaveLength(10)
    for (const q of res.body.questions) expect(q).not.toHaveProperty('answer')
  })

  it('grades 10/10 as 100% passed', async () => {
    const res = await grade(correct)
    expect(res.body).toMatchObject({ correct: 10, total: 10, percent: 100, passed: true })
  })

  it('grades 7/10 as 70% passed', async () => {
    expect((await grade(withCorrect(7))).body).toMatchObject({ percent: 70, passed: true })
  })

  it('grades 6/10 as 60% not passed, with per-question results', async () => {
    const res = await grade(withCorrect(6))
    expect(res.body).toMatchObject({ percent: 60, passed: false })
    expect(res.body.results).toHaveLength(10)
    expect(res.body.results[0]).toEqual({ id: exam[0].id, correct: true })
  })

  it('400 when the number of answers is wrong', async () => {
    expect((await grade(correct.slice(0, 9))).status).toBe(400)
  })

  it('400 when an answer index is out of range', async () => {
    const answers = [...correct]
    answers[0] = 9
    expect((await grade(answers)).status).toBe(400)
  })
})
