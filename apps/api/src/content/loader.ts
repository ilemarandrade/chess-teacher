import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import type { BoardStep, ExamQuestion, Lang, Module, Segment } from './types'

// Module file format (content/<lang>/modules/NN-name.md):
//   front-matter: id, title, objectives[]
//   body: segments, each starting with a `## internal-name` line (never spoken),
//         followed by the text, optionally followed by a ```board block:
//           fen: <FEN>
//           moves: e4 e5 Nf3           (one line, moves are played silently)
//         or one line per move with what the tutor says while it is played:
//           moves:
//           - e4 | The king's pawn takes the center.
const BOARD_BLOCK = /```board\s*\n([\s\S]*?)```/

/** Reads the lines of a board block: `fen:` and `moves:` (inline list, or `- san | text` lines below). */
function parseBoard(block: string): { fen: string; moves: BoardStep[] } {
  let fen = ''
  const moves: BoardStep[] = []
  for (const line of block.split('\n')) {
    const item = line.match(/^\s*-\s*(\S+)\s*(?:\|\s*(.*))?$/)
    if (item) {
      moves.push(item[2]?.trim() ? { san: item[1], say: item[2].trim() } : { san: item[1] })
      continue
    }
    const i = line.indexOf(':')
    if (i <= 0) continue
    const key = line.slice(0, i).trim()
    const value = line.slice(i + 1).trim()
    if (key === 'fen') fen = value
    else if (key === 'moves') moves.push(...value.split(/\s+/).filter(Boolean).map((san) => ({ san })))
  }
  return { fen, moves }
}

function parseSegment(raw: string): Segment {
  const match = raw.match(BOARD_BLOCK)
  const text = raw.replace(BOARD_BLOCK, '').trim()
  return match ? { text, board: parseBoard(match[1]) } : { text }
}

function parseModule(file: string): Module {
  const { data, content } = matter(fs.readFileSync(file, 'utf8'))
  const segments = content
    .split(/^## .*$/m) // everything before the first `## ` is discarded
    .slice(1)
    .map((s) => parseSegment(s))
    .filter((s) => s.text.length > 0)
  return { id: data.id, title: data.title, objectives: data.objectives ?? [], segments }
}

export function createContentLoader(rootDir: string) {
  const loadModules = (lang: Lang): Module[] => {
    const dir = path.join(rootDir, lang, 'modules')
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .sort() // NN- prefix defines course order
      .map((f) => parseModule(path.join(dir, f)))
  }
  return {
    loadModules,
    loadModule: (lang: Lang, id: string) => loadModules(lang).find((m) => m.id === id),
    loadExam: (lang: Lang): ExamQuestion[] =>
      JSON.parse(fs.readFileSync(path.join(rootDir, lang, 'exam.json'), 'utf8')),
  }
}
