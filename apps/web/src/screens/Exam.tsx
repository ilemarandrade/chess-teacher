import { useEffect, useRef, useState } from 'react'
import { fetchExam, gradeExam } from '../api/client'
import type { ExamQuestionPublic, GradeResult, Lang } from '../api/types'
import { t } from '../i18n'
import type { Progress } from '../store/progress'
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

  if (!questions) {
    return (
      <section className="card">
        {failed === 'load' ? (
          <>
            <p>{t(lang, 'errorGeneric')}</p>
            <button onClick={load}>{t(lang, 'retry')}</button>
          </>
        ) : (
          t(lang, 'loading')
        )}
      </section>
    )
  }

  if (result) {
    return (
      <section className="card">
        <p>{t(lang, 'examResult', { percent: result.percent, correct: result.correct, total: result.total })}</p>
        <p>{t(lang, result.passed ? 'examPassed' : 'examFailed')}</p>
        <button onClick={onDone}>{t(lang, 'back')}</button>
      </section>
    )
  }

  const q = questions[index]
  const last = index === questions.length - 1
  const chosen = answers[index]
  const submit = async () => {
    setFailed(null)
    let graded: GradeResult
    try {
      graded = await grade(lang, answers) // answers stay in state, so Retry resends them
    } catch {
      return void setFailed('grade')
    }
    setResult(graded)
    onProgress({ ...progress, examResult: { percent: graded.percent, passed: graded.passed, at: new Date().toISOString() } })
  }

  return (
    <section className="card">
      <small>{t(lang, 'examQuestionOf', { n: index + 1, total: questions.length })}</small>
      <h2>{q.prompt}</h2>
      <fieldset>
        {q.options.map((option, i) => (
          <label key={option} style={{ display: 'block' }}>
            <input
              type="radio"
              name={q.id}
              checked={chosen === i}
              onChange={() => setAnswers((a) => Object.assign([...a], { [index]: i }))}
            />
            {option}
          </label>
        ))}
      </fieldset>
      <div className="row">
        <label>
          <input type="checkbox" checked={muted} onChange={(e) => { setMuted(e.target.checked); voice.stop() }} />
          {t(lang, 'mute')}
        </label>
        {failed === 'grade' && (
          <>
            <span>{t(lang, 'errorGeneric')}</span>
            <button onClick={submit}>{t(lang, 'retry')}</button>
          </>
        )}
        {last ? (
          <button disabled={chosen === undefined} onClick={submit}>{t(lang, 'submit')}</button>
        ) : (
          <button disabled={chosen === undefined} onClick={() => setIndex(index + 1)}>{t(lang, 'next')}</button>
        )}
      </div>
    </section>
  )
}
