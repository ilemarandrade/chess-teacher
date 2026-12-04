import { Annotation, END, START, StateGraph } from '@langchain/langgraph'
import type { BoardStep, Lang, Module } from '../content/types'
import type { Intent, LessonLlm } from '../llm'
import { copy } from './copy'
import { quickIntent } from './quick-intent'
import { answerSystem, answerUser, clarifySystem, clarifyUser, narrateSystem, narrateUser } from './prompts'

/*
 * ───────────────────────────── HOW THE AGENT WORKS ─────────────────────────────
 *
 * The lesson is a small state machine built with LangGraph. The CODE decides the
 * path; the LLM only talks inside some of the steps (marked "LLM" below).
 *
 * The API is stateless: each HTTP request runs ONE pass through this graph and
 * returns where the lesson should go next ({segmentIdx, phase}). The browser
 * remembers that and sends it back with the next request.
 *
 *   request.phase      what happens                                   next phase
 *   ─────────────────  ─────────────────────────────────────────────  ─────────────
 *   greet              saludo: fixed greeting with the student name   narrate (idx 0)
 *   narrate            narrar (LLM): board demo + spoken segment,     await_clear
 *                      then the fixed question "was that clear?"
 *   await_clear        interpretar_claridad (LLM classifier) →
 *                        yes      → avanzar: more segments? → narrate (idx+1)
 *                                            last one?       → await_close (asks "any questions?")
 *                        no/rephrase → aclarar (LLM): explain it another way → await_clear
 *                        repeat   → repetir: tell client to replay audio  → await_clear
 *                        question → responder (LLM)                       → await_clear
 *   await_close        interpretar_cierre (LLM classifier) →
 *                        no       → completo: module finished             → complete
 *                        yes      → ask "tell me your question"           → await_close
 *                        repeat   → repetir                               → await_close
 *                        question → responder (LLM)                       → await_close
 *   interrupt          (user cut the voice mid-narration; `resume` says what was cut:
 *                       'greet' or 'narrate')  interpretar_interrupcion (LLM classifier) →
 *                        question → responder (LLM), then resume          → narrate (same segment; 0 if greeting)
 *                        yes/no/repeat → reanudar: just narrate again      → narrate (same segment; 0 if greeting)
 *
 * Output goes to the client as events: text deltas (to be spoken), `board`
 * (demo moves taken from the .md file, never from the LLM), `action` (replay),
 * `error`, and a final `done` with the next {segmentIdx, phase}.
 * Interactions are traced in LangSmith when LANGSMITH_TRACING=true.
 */

export type Phase = 'greet' | 'narrate' | 'await_clear' | 'await_close' | 'interrupt' | 'complete'

export interface LessonRequest {
  lang: Lang
  name: string
  moduleId: string
  segmentIdx: number
  phase: Phase
  userText?: string
  /** Only for phase 'interrupt': which request was cut off, so the lesson resumes there instead of skipping ahead. */
  resume?: 'greet' | 'narrate'
  /** What the tutor just said, so a re-explanation uses different words. */
  previous?: string
}

export type LessonEvent =
  | { type: 'text'; delta: string }
  | { type: 'board'; fen: string; moves: BoardStep[] }
  | { type: 'action'; action: 'replay' }
  | { type: 'error'; message: string }
  | { type: 'done'; segmentIdx: number; phase: Phase }

// Graph state: the incoming request, the intent the classifier found, and the
// next position of the lesson (what the nodes ultimately decide).
const State = Annotation.Root({
  req: Annotation<LessonRequest>(),
  intent: Annotation<Intent | undefined>(),
  segmentIdx: Annotation<number>(),
  phase: Annotation<Phase>(),
})

/** Builds the graph for one request. `emit` pushes events to the HTTP stream. */
function buildLessonGraph(deps: { llm: LessonLlm; module: Module }, emit: (e: LessonEvent) => void) {
  const { llm, module } = deps
  const text = (delta: string) => emit({ type: 'text', delta })

  // Streams an LLM reply to the client as it is generated.
  const speak = async (system: string, user: string) => {
    for await (const chunk of llm.stream(system, user)) text(chunk)
  }

  // ── Steps decided by code ──────────────────────────────────────────────────

  // greet: fixed hello, then start with the first segment.
  const saludo = async (s: typeof State.State) => {
    text(copy(s.req.lang).greet(s.req.name, module.title))
    return { segmentIdx: 0, phase: 'narrate' as Phase }
  }

  // yes on "was that clear?": next segment, or the closing question after the last one.
  const avanzar = async (s: typeof State.State) => {
    if (s.segmentIdx + 1 < module.segments.length)
      return { segmentIdx: s.segmentIdx + 1, phase: 'narrate' as Phase }
    text(copy(s.req.lang).closeQuestion())
    return { phase: 'await_close' as Phase }
  }

  // repeat: the client still has the last narration, so it replays it. No LLM call.
  const repetir = async (s: typeof State.State) => {
    emit({ type: 'action', action: 'replay' })
    return { phase: (s.req.phase === 'await_close' ? 'await_close' : 'await_clear') as Phase }
  }

  // "any questions?" answered with plain yes: invite the actual question.
  const pedirPregunta = async (s: typeof State.State) => {
    text(copy(s.req.lang).askYourQuestion)
    return { phase: 'await_close' as Phase }
  }

  // no questions left: module is done. The client records the progress.
  const completo = async (s: typeof State.State) => {
    text(copy(s.req.lang).farewell)
    return { phase: 'complete' as Phase }
  }

  // ── Steps where the LLM speaks ─────────────────────────────────────────────

  // narrar: speak the segment, show the board demo (from the .md), ask how it is going.
  const narrar = async (s: typeof State.State) => {
    const segment = module.segments[s.segmentIdx]
    await speak(narrateSystem(s.req.lang), narrateUser(segment))
    // The demo comes AFTER the explanation: the client plays it move by move, then the check-in question follows.
    if (segment.board) emit({ type: 'board', fen: segment.board.fen, moves: segment.board.moves })
    text(` ${copy(s.req.lang).checkQuestion()}`)
    return { phase: 'await_clear' as Phase }
  }

  // aclarar: the student did not understand; explain the same segment differently.
  const aclarar = async (s: typeof State.State) => {
    await speak(clarifySystem(s.req.lang), clarifyUser(module.segments[s.segmentIdx], s.req.previous))
    text(` ${copy(s.req.lang).checkQuestion()}`)
    return { phase: 'await_clear' as Phase }
  }

  // responder: free question, answered only with this module's content.
  // Afterwards the flow returns to whichever question was pending.
  const responder = async (s: typeof State.State) => {
    await speak(answerSystem(s.req.lang, module), answerUser(s.req.userText ?? ''))
    if (s.req.phase === 'interrupt') return resumePosition(s) // answered the interruption → go back to the cut narration
    if (s.req.phase === 'await_close') {
      text(` ${copy(s.req.lang).closeQuestion()}`)
      return { phase: 'await_close' as Phase }
    }
    text(` ${copy(s.req.lang).checkQuestion()}`)
    return { phase: 'await_clear' as Phase }
  }

  // After an interruption the cut segment is narrated again (a greeting cut off resumes at segment 0).
  const resumePosition = (s: typeof State.State) => ({
    segmentIdx: s.req.resume === 'greet' ? 0 : s.req.segmentIdx,
    phase: 'narrate' as Phase,
  })
  const reanudar = async (s: typeof State.State) => resumePosition(s)

  // ── Classifiers: turn the spoken reply into an Intent ──────────────────────
  const interpretarClaridad = async (s: typeof State.State) => ({
    intent: quickIntent(s.req.userText ?? '', 'clear') ?? (await llm.classify(s.req.userText ?? '', 'clear', s.req.lang)),
  })
  const interpretarInterrupcion = async (s: typeof State.State) => ({
    intent: quickIntent(s.req.userText ?? '', 'clear') ?? (await llm.classify(s.req.userText ?? '', 'clear', s.req.lang)),
  })
  const interpretarCierre = async (s: typeof State.State) => ({
    intent: quickIntent(s.req.userText ?? '', 'close') ?? (await llm.classify(s.req.userText ?? '', 'close', s.req.lang)),
  })

  return new StateGraph(State)
    .addNode('saludo', saludo)
    .addNode('narrar', narrar)
    .addNode('interpretar_claridad', interpretarClaridad)
    .addNode('interpretar_cierre', interpretarCierre)
    .addNode('interpretar_interrupcion', interpretarInterrupcion)
    .addNode('reanudar', reanudar)
    .addNode('avanzar', avanzar)
    .addNode('aclarar', aclarar)
    .addNode('repetir', repetir)
    .addNode('responder', responder)
    .addNode('pedir_pregunta', pedirPregunta)
    .addNode('completo', completo)
    // Entry: which node runs first depends on the phase the client sent.
    .addConditionalEdges(START, (s) => {
      switch (s.req.phase) {
        case 'greet': return 'saludo'
        case 'narrate': return 'narrar'
        case 'await_clear': return 'interpretar_claridad'
        case 'await_close': return 'interpretar_cierre'
        case 'interrupt': return 'interpretar_interrupcion'
        default: return END
      }
    })
    // After "was that clear?": the intent picks the branch.
    .addConditionalEdges('interpretar_claridad', (s) => {
      switch (s.intent) {
        case 'yes': return 'avanzar'
        case 'no':
        case 'rephrase': return 'aclarar'
        case 'repeat': return 'repetir'
        default: return 'responder'
      }
    })
    // After "any questions?": no = finished, yes = ask for it, question = answer it.
    .addConditionalEdges('interpretar_cierre', (s) => {
      switch (s.intent) {
        case 'no': return 'completo'
        case 'yes': return 'pedir_pregunta'
        case 'repeat': return 'repetir'
        default: return 'responder'
      }
    })
    // After an interruption: a real question gets answered, anything else just resumes.
    .addConditionalEdges('interpretar_interrupcion', (s) => (s.intent === 'question' ? 'responder' : 'reanudar'))
    // Every action node ends the request; the client continues with the next one.
    .addEdge('saludo', END)
    .addEdge('narrar', END)
    .addEdge('avanzar', END)
    .addEdge('aclarar', END)
    .addEdge('repetir', END)
    .addEdge('responder', END)
    .addEdge('pedir_pregunta', END)
    .addEdge('completo', END)
    .addEdge('reanudar', END)
    .compile()
}

/**
 * Runs one step of the lesson and yields its events as they happen.
 * Any failure (LLM down, timeout…) becomes an `error` event, and `done` keeps
 * the position the client sent so it can simply retry the same request.
 */
export async function* runLessonStep(
  req: LessonRequest,
  deps: { llm: LessonLlm; module: Module },
): AsyncGenerator<LessonEvent> {
  const queue: LessonEvent[] = []
  let wake: (() => void) | undefined
  const emit = (e: LessonEvent) => {
    queue.push(e)
    wake?.()
  }

  const graph = buildLessonGraph(deps, emit)
  let finished = false
  let final: { segmentIdx: number; phase: Phase } = { segmentIdx: req.segmentIdx, phase: req.phase }
  const running = graph
    .invoke({ req, segmentIdx: req.segmentIdx, phase: req.phase })
    .then((s) => {
      final = { segmentIdx: s.segmentIdx, phase: s.phase }
    })
    .catch((err: unknown) => {
      emit({ type: 'error', message: err instanceof Error ? err.message : String(err) })
    })
    .finally(() => {
      finished = true
      wake?.()
    })

  // Bridge: the graph pushes events into `queue`; we hand them out one by one.
  while (!finished || queue.length > 0) {
    if (queue.length === 0) await new Promise<void>((resolve) => (wake = resolve))
    while (queue.length > 0) yield queue.shift()!
  }
  await running
  yield { type: 'done', ...final }
}
