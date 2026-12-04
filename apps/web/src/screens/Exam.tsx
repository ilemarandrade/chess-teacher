import { useEffect, useRef, useState } from 'react'
import { fetchExam, gradeExam } from '../api/client'
import type { ExamQuestionPublic, GradeResult, Lang } from '../api/types'
import { t } from '../i18n'
import type { Progress } from '../store/progress'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Segmented } from '../ui/Segmented'
import type { VoiceOutput } from '../voice/output'

interface Props {
  lang: Lang
  name: string
  progress: Progress
  onProgress: (p: Progress) => void
  onDone: () => void
  voice: VoiceOutput
  loadExam?: (lang: Lang) => Promise<ExamQuestionPublic[]>
  grade?: (lang: Lang, answers: number[]) => Promise<GradeResult>
}

// The exam has no LLM: a spoken greeting, one multiple-choice question at a time
// (read aloud), and grading by the API so the correct answers never reach the browser.
export function Exam({ lang, name, progress, onProgress, onDone, voice, loadExam = fetchExam, grade = gradeExam }: Props) {
  const [questions, setQuestions] = useState<ExamQuestionPublic[] | null>(null)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])
  const [result, setResult] = useState<GradeResult | null>(null)
  const [muted, setMuted] = useState(false)
  const [failed, setFailed] = useState<'load' | 'grade' | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const intro = useRef(false)

  const say = (text: string) => {
    if (!muted && voice.isSupported()) voice.speak(text, lang)
  }

  const load = () => {
    setFailed(null)
    loadExam(lang).then(setQuestions).catch(() => setFailed('load'))
  }
  useEffect(() => {
    load()
    return () => voice.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])

  // Greeting once, then each question as it appears.
  useEffect(() => {
    if (!questions) return
    voice.stop()
    if (!intro.current) {
      intro.current = true
      say(t(lang, 'examIntro', { name }))
    }
    const q = questions[index]
    say(`${q.prompt} ${q.options.join('. ')}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions, index])

  // The result replaces the whole screen, so move focus to its heading: that announces it reliably.
  useEffect(() => {
    if (result) resultHeading.current?.focus()
  }, [result])

  if (!questions) {
    return (
      <Card as="section" className="p-5 mx-4 my-6 max-w-2xl md:mx-auto">
        {failed === 'load' ? (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="font-bold">{t(lang, 'examLoadError')}</p>
            <Button onClick={load}>{t(lang, 'retry')}</Button>
          </div>
        ) : (
          <p role="status">{t(lang, 'loading')}</p>
        )}
      </Card>
    )
  }

  if (result) {
    return (
      <Card as="section" className="p-5 mx-4 my-6 flex max-w-2xl flex-col gap-5 md:mx-auto">
        <div className="flex flex-col gap-1">
          <h1 ref={resultHeading} tabIndex={-1} aria-describedby="exam-summary" className="text-6xl font-black text-ink focus:outline-none">
            {result.percent} %
          </h1>
          <div id="exam-summary" className="flex flex-col gap-1">
          <p className="text-lg font-bold">{t(lang, 'examCorrectOf', { correct: result.correct, total: result.total })}</p>
          <p>{t(lang, result.passed ? 'examPassed' : 'examFailed')}</p>
          </div>
        </div>
        <section aria-labelledby="exam-answers" className="flex flex-col gap-2">
          <h2 id="exam-answers" className="text-base font-bold">{t(lang, 'examAnswers')}</h2>
          <ul className="flex flex-wrap gap-2">
            {result.results.map((r, i) => (
              <li
                key={r.id}
                data-testid="answer-cell"
                data-correct={r.correct ? 'true' : 'false'}
                aria-label={`${i + 1}: ${r.correct ? '✓' : '✗'}`}
                className={`flex size-10 items-center justify-center border-[3px] border-ink text-sm font-bold ${
                  r.correct ? 'bg-ink text-paper' : 'border-dotted bg-paper text-ink'
                }`}
              >
                {i + 1}
              </li>
            ))}
          </ul>
          <p className="text-sm">{t(lang, 'examLegend')}</p>
        </section>
        <div>
          <Button onClick={onDone}>{t(lang, 'back')}</Button>
        </div>
      </Card>
    )
  }

  const q = questions[index]
  const last = index === questions.length - 1
  const chosen = answers[index]
  const submit = async () => {
    if (inFlight.current) return // no double submission while grading
    inFlight.current = true
    setSubmitting(true)
    setFailed(null)
    let graded: GradeResult
    try {
      graded = await grade(lang, answers) // answers stay in state, so Retry resends them
    } catch {
      return void setFailed('grade')
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
    setResult(graded)
    onProgress({ ...progress, examResult: { percent: graded.percent, passed: graded.passed, at: new Date().toISOString() } })
  }

  return (
    <Card as="section" className="p-5 mx-4 my-6 flex max-w-2xl flex-col gap-5 md:mx-auto">
      <Segmented
        total={questions.length}
        filled={index}
        current={index}
        label={t(lang, 'examQuestionOf', { n: index + 1, total: questions.length })}
      />
      <p className="text-sm font-bold">{t(lang, 'examQuestionOf', { n: index + 1, total: questions.length })}</p>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-xl font-bold">{q.prompt}</legend>
        {q.options.map((option, i) => (
          <label
            key={option}
            data-letter={String.fromCharCode(65 + i)}
            className="flex min-h-11 cursor-pointer items-center gap-3 border-[3px] border-ink bg-paper px-3 py-2 before:flex before:size-8 before:shrink-0 before:items-center before:justify-center before:border-2 before:border-ink before:bg-cream before:font-bold before:text-ink before:content-[attr(data-letter)] has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-4 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-tan"
          >
            <input
              type="radio"
              name={q.id}
              className="sr-only"
              checked={chosen === i}
              onChange={() => setAnswers((a) => Object.assign([...a], { [index]: i }))}
            />
            {option}
          </label>
        ))}
      </fieldset>
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          className="size-5 accent-brown focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan"
          checked={muted}
          onChange={(e) => { setMuted(e.target.checked); voice.stop() }}
        />
        {t(lang, 'mute')}
      </label>
      {failed === 'grade' && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="font-bold">{t(lang, 'examGradeError')}</p>
          <Button variant="secondary" disabled={submitting} onClick={submit}>{t(lang, 'retry')}</Button>
        </div>
      )}
      <div>
        {last ? (
          <Button disabled={chosen === undefined || submitting} onClick={submit}>{t(lang, 'submit')}</Button>
        ) : (
          <Button disabled={chosen === undefined} onClick={() => setIndex(index + 1)}>{t(lang, 'next')}</Button>
        )}
      </div>
    </Card>
  )
}
