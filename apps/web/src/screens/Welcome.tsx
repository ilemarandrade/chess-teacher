import { useState } from 'react'
import type { Lang } from '../api/types'
import { t } from '../i18n'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Chip } from '../ui/Chip'
import { IconArrowRight } from '../ui/icons'

// Decorative placement copied from Inicio.dc.html: [glyph, side, column, row].
// U+FE0E forces text presentation, as in the canvas.
const PIECES: [string, 'pw' | 'pk', number, number][] = [
  ['♞︎', 'pw', 5, 2],
  ['♚︎', 'pk', 7, 1],
  ['♜︎', 'pk', 3, 1],
  ['♚︎', 'pw', 5, 8],
  ['♟︎', 'pk', 1, 2],
  ['♟︎', 'pk', 2, 2],
  ['♟︎', 'pk', 7, 2],
  ['♟︎', 'pk', 8, 2],
  ['♟︎', 'pw', 1, 7],
  ['♟︎', 'pw', 2, 7],
  ['♟︎', 'pw', 7, 7],
  ['♟︎', 'pw', 8, 7],
  ['♛︎', 'pw', 4, 8],
  ['♝︎', 'pw', 6, 8],
]
const HIGHLIGHTS: [number, number][] = [
  [7, 1],
  [3, 1],
]
const COLS = ['col-start-1', 'col-start-2', 'col-start-3', 'col-start-4', 'col-start-5', 'col-start-6', 'col-start-7', 'col-start-8']
const ROWS = ['row-start-1', 'row-start-2', 'row-start-3', 'row-start-4', 'row-start-5', 'row-start-6', 'row-start-7', 'row-start-8']
const SIDE = {
  pw: 'text-paper [-webkit-text-stroke:1.5px_#1A1512]',
  pk: 'text-ink',
}

export function Welcome({ lang, onStart }: { lang: Lang; onStart: (name: string) => void }) {
  const [name, setName] = useState('')
  const valid = name.trim().length > 0
  return (
    <section className="mx-auto flex w-full flex-1 flex-wrap items-center justify-center gap-6 px-4 py-[18px] font-sans text-ink md:gap-14 md:px-12 md:py-14">
      <div className="flex w-full min-w-0 max-w-[560px] flex-col gap-[22px] md:flex-[1_1_420px]">
        <span className="self-start">
          <Chip tone="plain">{t(lang, 'welcomeChip')}</Chip>
        </span>
        <h1 className="text-[34px] font-bold leading-[1.05] md:text-[60px] md:leading-[1.02]">{t(lang, 'welcomeTitle')}</h1>
        <p className="text-[17px] leading-[1.45] md:text-[20px]">{t(lang, 'welcomeText')}</p>
        <form
          className="mt-1.5 flex flex-col gap-2.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) onStart(name.trim())
          }}
        >
          <label htmlFor="welcome-name" className="text-base font-bold">
            {t(lang, 'nameLabel')}
          </label>
          <div className="flex flex-wrap gap-4">
            <input
              id="welcome-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t(lang, 'namePlaceholder')}
              maxLength={60}
              autoFocus
              className="min-h-[52px] min-w-0 flex-[1_1_220px] border-[3px] border-ink bg-paper px-3.5 py-3 font-sans text-[17px] text-ink focus:shadow-[5px_5px_0_#B58863] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan"
            />
            <Button type="submit" disabled={!valid} icon={<IconArrowRight size={20} />}>
              {t(lang, 'start')}
            </Button>
          </div>
        </form>
      </div>
      <div aria-hidden="true" data-testid="welcome-board" className="flex w-full max-w-[436px] flex-none md:w-auto">
        <Card className="w-full p-[18px] md:inline-block md:w-auto">
          <div className="relative aspect-square w-full border-[3px] border-ink bg-[conic-gradient(#B58863_25%,#F0D9B5_0_50%,#B58863_0_75%,#F0D9B5_0)] bg-[length:25%_25%] md:h-[400px] md:w-[400px]">
            <div className="absolute inset-0 grid grid-cols-8 grid-rows-8 text-[32px] md:text-[44px]">
              {HIGHLIGHTS.map(([c, r]) => (
                <span key={`h${c}${r}`} className={`${COLS[c - 1]} ${ROWS[r - 1]} shadow-[inset_0_0_0_4px_#1A1512]`} />
              ))}
              {PIECES.map(([g, side, c, r]) => (
                <span key={`${c}${r}`} className={`${COLS[c - 1]} ${ROWS[r - 1]} flex items-center justify-center leading-none ${SIDE[side]}`}>
                  {g}
                </span>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </section>
  )
}
