import { useEffect, useRef, useState, type ReactNode } from 'react'
import { fetchExam, gradeExam } from '../api/client'
import type { ExamQuestionPublic, GradeResult, Lang } from '../api/types'
import { t } from '../i18n'
import type { Progress } from '../store/progress'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Chip } from '../ui/Chip'
import { IconArrowRight } from '../ui/icons'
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

// Pass mark shown in the result note. Must match PASS_PERCENT in apps/api/src/routes/exam.ts
// (the API grades; it does not send the threshold to the browser).
const PASS_PERCENT = 70

// The exam has no LLM: a spoken greeting, one multiple-choice question at a time
// (read aloud), and grading by the API so the correct answers never reach the browser.
export function Exam({ lang, name, progress, onProgress, onDone, voice, loadExam = fetchExam, grade = gradeExam }: Props) {
  const [questions, setQuestions] = useState<ExamQuestionPublic[] | null>(null)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])
  const [result, setResult] = useState<GradeResult | null>(null)
  const [speech, setSpeech] = useState(true) // "Leer preguntas en voz alta": on by default
  const [failed, setFailed] = useState<'load' | 'grade' | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const errorHeading = useRef<HTMLHeadingElement>(null)
  const intro = useRef(false)

  const say = (text: string) => {
    if (speech && voice.isSupported()) voice.speak(text, lang)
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
  // Same for the error cards: they replace the form (or the loading text), so focus would otherwise drop to body.
  useEffect(() => {
    if (failed) errorHeading.current?.focus()
  }, [failed])

  // Canvas result card, also used for the load and grade error states.
  const resultCard = (body: ReactNode) => (
    <Page>
      {body}
    </Page>
  )
  const actions = (retry?: { onClick: () => void; disabled?: boolean }) => (
    <div className="mt-2 flex flex-wrap gap-4">
      {retry ? (
        <Button disabled={retry.disabled} onClick={retry.onClick}>{t(lang, 'retry')}</Button>
      ) : null}
      <Button variant={retry ? 'secondary' : 'primary'} onClick={onDone}>{t(lang, 'lessonBackToModules')}</Button>
    </div>
  )
  const errorCard = (title: string, text: string, retry: { onClick: () => void; disabled?: boolean }) =>
    resultCard(
      <div role="alert" className="flex flex-col gap-[22px]">
        <Top chip={<Chip tone="now">{t(lang, 'examChipError')}</Chip>} lang={lang} />
        <h1 ref={errorHeading} tabIndex={-1} className="m-0 text-[28px] font-bold leading-[1.15] focus:outline-none md:text-4xl">{title}</h1>
        <p className="m-0 text-lg font-medium leading-[1.4] md:text-xl">{text}</p>
        {actions(retry)}
      </div>,
    )

  if (!questions) {
    if (failed === 'load') return errorCard(t(lang, 'examLoadError'), t(lang, 'examLoadErrorBody'), { onClick: load })
    return (
      <Page>
        <p role="status">{t(lang, 'loading')}</p>
      </Page>
    )
  }

  const q = questions[index]
  const last = index === questions.length - 1
  const chosen = answers[index]
  const submit = async () => {
    if (inFlight.current) return // no double submission while grading
    inFlight.current = true
    setSubmitting(true)
    let graded: GradeResult
    try {
      graded = await grade(lang, answers) // answers stay in state, so Retry resends them
    } catch {
      return void setFailed('grade')
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
    setFailed(null)
    setResult(graded)
    onProgress({ ...progress, examResult: { percent: graded.percent, passed: graded.passed, at: new Date().toISOString() } })
  }

  if (result) {
    return resultCard(
      <div className="flex flex-col gap-[22px]">
        <Top chip={<Chip tone={result.passed ? 'ok' : 'now'}>{t(lang, result.passed ? 'examChipPassed' : 'examChipFailed')}</Chip>} lang={lang} />
        <h1 ref={resultHeading} tabIndex={-1} aria-describedby="exam-summary" className="m-0 text-[28px] font-bold leading-[1.15] focus:outline-none md:text-4xl">
          {t(lang, result.passed ? 'examPassedTitle' : 'examFailedTitle', { percent: PASS_PERCENT })}
        </h1>
        <div className="flex flex-col gap-[18px]">
          <div id="exam-summary" className="flex flex-wrap items-baseline gap-3.5">
            <div className="text-5xl font-bold leading-none md:text-[64px]">{result.percent} %</div>
            <div className="text-xl font-medium">{t(lang, 'examCorrectOf', { correct: result.correct, total: result.total })}</div>
          </div>
          <div>
            <h2 className="m-0 mb-2.5 text-[13px] font-bold uppercase tracking-[0.08em]">{t(lang, 'examAnswers')}</h2>
            <ul className="m-0 grid list-none gap-1.5 p-0" style={{ gridTemplateColumns: `repeat(${Math.min(result.results.length, 10)}, minmax(0, 1fr))` }}>
              {result.results.map((r, i) => {
                const label = t(lang, r.correct ? 'examAnswerCorrect' : 'examAnswerIncorrect')
                return (
                  <li
                    key={r.id}
                    data-testid="answer-cell"
                    data-correct={r.correct ? 'true' : 'false'}
                    aria-label={`${i + 1}: ${label}`}
                    className={`flex aspect-square min-h-9 items-center justify-center border-[3px] border-ink text-[15px] font-bold ${
                      r.correct ? 'bg-ink text-cream' : 'border-dashed bg-paper text-brown'
                    }`}
                  >
                    {i + 1}
                  </li>
                )
              })}
            </ul>
            <p className="m-0 mt-2.5 text-sm font-medium">
              {t(lang, 'examLegend')} · {t(lang, 'examPassNote', { percent: PASS_PERCENT })}
            </p>
          </div>
        </div>
        <p className="m-0 text-lg font-medium leading-[1.4] md:text-xl">
          {t(lang, result.passed ? 'examPassedBody' : 'examFailedBody')}
        </p>
        {actions()}
      </div>,
    )
  }

  if (failed === 'grade') {
    return errorCard(t(lang, 'examGradeError'), t(lang, 'examGradeErrorBody'), { onClick: submit, disabled: submitting })
  }

  const total = questions.length
  return (
    <Page>
      <div className="flex flex-col gap-[22px]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-[13px] font-bold uppercase tracking-[0.08em]">{t(lang, 'examCardTitle')}</div>
          <div className="text-base font-bold">{t(lang, 'examQuestionOf', { n: index + 1, total })}</div>
        </div>
        <Segmented total={total} filled={index} current={index} label={t(lang, 'examQuestionOf', { n: index + 1, total })} />
        <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
          <legend className="mb-4 [overflow-wrap:anywhere] mt-1.5 p-0 text-2xl font-bold leading-[1.2] md:text-[32px]">{q.prompt}</legend>
          {q.options.map((option, i) => (
            <label
              key={option}
              data-letter={String.fromCharCode(65 + i)}
              className="flex min-h-16 w-full min-w-0 cursor-pointer [overflow-wrap:anywhere] items-center gap-4 border-[3px] border-ink bg-paper px-4 py-3 text-lg font-medium text-ink shadow-[4px_4px_0_#1A1512] before:flex before:size-9 before:flex-none before:items-center before:justify-center before:border-[3px] before:border-ink before:bg-cream before:text-base before:font-bold before:text-ink before:content-[attr(data-letter)] hover:bg-cream has-[:checked]:bg-ink has-[:checked]:text-cream has-[:checked]:shadow-[4px_4px_0_#B58863] has-[:checked]:before:bg-cream has-[:checked]:before:text-ink has-[:focus-visible]:outline-4 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-tan"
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
        <div className="mt-2 flex flex-wrap items-center gap-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] font-medium">
            <input
              type="checkbox"
              className="size-[22px] accent-ink focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan"
              checked={speech}
              onChange={(e) => { setSpeech(e.target.checked); voice.stop() }}
            />
            {t(lang, 'examReadAloud')}
          </label>
          {last ? (
            <Button className="ml-auto" disabled={chosen === undefined || submitting} onClick={submit}>{t(lang, 'submit')}</Button>
          ) : (
            <Button className="ml-auto" icon={<IconArrowRight size={20} />} disabled={chosen === undefined} onClick={() => setIndex(index + 1)}>{t(lang, 'next')}</Button>
          )}
        </div>
      </div>
    </Page>
  )
}

// Canvas layout: card of max 760px centred on the page, top aligned.
function Page({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-[808px] px-4 py-[18px] md:px-6 md:py-12">
      <Card as="section" className="w-full min-w-0 p-5 md:p-8">{children}</Card>
    </div>
  )
}

function Top({ chip, lang }: { chip: ReactNode; lang: Lang }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="text-[13px] font-bold uppercase tracking-[0.08em]">{t(lang, 'examCardTitle')}</div>
      {chip}
    </div>
  )
}
