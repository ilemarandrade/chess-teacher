import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import type { ExamQuestion, Lang, Module, Segment } from './types'

// Module file format (content/<lang>/modules/NN-name.md):
//   front-matter: id, title, objectives[]
//   body: segments, each starting with a `## internal-name` line (never spoken),
//         followed by the text, optionally followed by a ```board block:
//           fen: <FEN>
//           moves: e4 e5 Nf3
const BOARD_BLOCK = /```board\s*\n([\s\S]*?)```/

function parseSegment(raw: string): Segment {
  const match = raw.match(BOARD_BLOCK)
  const text = raw.replace(BOARD_BLOCK, '').trim()
  if (!match) return { text }
  const fields: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
    const i = line.indexOf(':')
    if (i > 0) fields[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return { text, board: { fen: fields.fen, moves: (fields.moves ?? '').split(/\s+/).filter(Boolean) } }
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
