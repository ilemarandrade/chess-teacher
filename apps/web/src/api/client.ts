import { parseSse } from './sse'
import type { LiveTokenResponse } from '../live/types'
import type { ExamQuestionPublic, GradeResult, Lang, LessonEvent, LessonRequest, ModuleInfo } from './types'

// In dev, Vite proxies /api to the API. In production set VITE_API_URL.
export const BASE =(import.meta.env?.VITE_API_URL as string | undefined) ?? ''

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`API error ${res.status}`)
  return res.json() as Promise<T>
}

/** Runs one lesson step; yields events as they stream in. Pass `signal` to cancel (interruption). */
export async function* lessonStep(req: LessonRequest, signal?: AbortSignal): AsyncGenerator<LessonEvent> {
  const res = await fetch(`${BASE}/api/lesson/step`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
    signal,
  })
  if (!res.ok || !res.body) throw new Error(`API error ${res.status}`)
  yield* parseSse(res.body)
}

export const fetchModules = (lang: Lang) =>
  fetch(`${BASE}/api/modules?lang=${lang}`).then((r) => json<{ modules: ModuleInfo[] }>(r)).then((d) => d.modules)

export const fetchExam = (lang: Lang) =>
  fetch(`${BASE}/api/exam?lang=${lang}`).then((r) => json<{ questions: ExamQuestionPublic[] }>(r)).then((d) => d.questions)

export const gradeExam = (lang: Lang, answers: number[]) =>
  fetch(`${BASE}/api/exam/grade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lang, answers }),
  }).then((r) => json<GradeResult>(r))

/** Asks the API for a one-session Gemini credential for this module (Live experiment). */
export async function fetchLiveToken(req: { lang: Lang; name: string; moduleId: string }): Promise<LiveTokenResponse> {
  const res = await fetch(`${BASE}/api/live/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  })
  if (res.status === 429) {
    const body = (await res.json().catch(() => ({}))) as { reason?: string }
    throw new Error(`limit:${body.reason ?? 'unknown'}`)
  }
  return json<LiveTokenResponse>(res)
}
