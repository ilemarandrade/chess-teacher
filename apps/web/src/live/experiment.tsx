import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { fetchLiveToken, fetchModules } from '../api/client'
import type { Lang, ModuleInfo } from '../api/types'
import { Board } from '../board/Board'
import { createPlayer, startMicrophone } from './audio'
import { GEMINI_LIVE_PRICES } from './cost'
import { startLiveSession } from './session'
import { postTrace } from './trace-client'
import { createGeminiTransport } from './transport'
import type { PublicSegment, TraceEvent } from './types'

// Throwaway page to test the live call and its rules. Deliberately unstyled.
function Experiment() {
  const [lang, setLang] = useState<Lang>('es')
  const [modules, setModules] = useState<ModuleInfo[]>([])
  const [moduleId, setModuleId] = useState('')
  const [name, setName] = useState('Ana')
  const [status, setStatus] = useState('idle')
  const [board, setBoard] = useState<{ fen: string; moves: string[]; applied: number }>()
  const [captions, setCaptions] = useState<string[]>([])
  const [strikes, setStrikes] = useState(0)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [events, setEvents] = useState<TraceEvent[]>([])
  const running = useRef<{ hangUp(): void } | undefined>(undefined)

  useEffect(() => {
    fetchModules(lang).then((m) => {
      setModules(m)
      setModuleId(m[0]?.id ?? '')
    })
  }, [lang])

  async function start() {
    setStatus('connecting')
    setCaptions([])
    setStrikes(0)
    setEvents([])
    setBoard(undefined)
    try {
      const token = await fetchLiveToken({ lang, name, moduleId })
      const player = createPlayer()
      let mic: { stop(): void } | undefined
      const deadline = Date.now() + token.maxSessionSeconds * 1000
      const clock = setInterval(() => setSecondsLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000))), 500)
      const movesFor = (fen: string, segments: PublicSegment[]) => segments.find((s) => s.board?.fen === fen)?.board?.moves ?? []
      const session = startLiveSession({
        token,
        lang,
        sessionId: crypto.randomUUID(),
        prices: GEMINI_LIVE_PRICES,
        createTransport: (handlers) => createGeminiTransport(token.token, token.model, token.apiVersion, handlers),
        postTrace,
        player,
        onBoard: (b) => setBoard(b ? { fen: b.fen, moves: movesFor(b.fen, token.segments), applied: b.applied } : undefined),
        onCaption: (role, text) => setCaptions((c) => [...c.slice(-30), `${role}: ${text}`]),
        onEvent: (e) => {
          setEvents((all) => [...all, e])
          if (e.type === 'strike') setStrikes(e.count)
        },
        onClosed: (reason) => {
          clearInterval(clock)
          mic?.stop()
          player.close()
          running.current = undefined
          setStatus(`closed: ${reason}`)
        },
      })
      running.current = session
      mic = await startMicrophone((pcm) => session.sendAudio(pcm))
      setStatus('in call')
    } catch (err) {
      setStatus(`error: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const saveMetrics = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(events, null, 2)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: `live-metrics-${Date.now()}.json` }).click()
    URL.revokeObjectURL(url)
  }
  const usage = [...events].reverse().find((e) => e.type === 'usage')

  return (
    <main style={{ fontFamily: 'sans-serif', maxWidth: 520, margin: '1rem auto' }}>
      <h1>Live experiment</h1>
      <p>
        <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
          <option value="es">es</option>
          <option value="en">en</option>
        </select>{' '}
        <select value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>{' '}
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </p>
      <p>
        <button onClick={start} disabled={status === 'connecting' || status === 'in call'}>
          Start
        </button>{' '}
        <button onClick={() => running.current?.hangUp()} disabled={status !== 'in call'}>
          Hang up
        </button>{' '}
        <button onClick={saveMetrics} disabled={!events.length}>
          Save metrics JSON
        </button>
      </p>
      <p>
        status: {status} · strikes: {strikes}/3 · time left: {secondsLeft}s
        {usage && usage.type === 'usage' ? ` · cost: $${usage.costUsd.toFixed(4)} (${usage.inputTokens} in / ${usage.outputTokens} out)` : ''}
      </p>
      {board && <Board fen={board.fen} moves={board.moves} applied={board.applied} />}
      <pre style={{ whiteSpace: 'pre-wrap' }}>{captions.join('\n')}</pre>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Experiment />
  </StrictMode>,
)
