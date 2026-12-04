import { useState } from 'react'
import type { Lang } from '../api/types'
import { t } from '../i18n'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

const PIECES = ['♟', '♞', '♝', '♜', '♛', '♚']

export function Welcome({ lang, onStart }: { lang: Lang; onStart: (name: string) => void }) {
  const [name, setName] = useState('')
  const valid = name.trim().length > 0
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10 font-sans text-ink">
      <div aria-hidden="true" className="flex justify-center gap-3 text-4xl text-brown sm:text-5xl">
        {PIECES.map((p) => (
          <span key={p}>{p}</span>
        ))}
      </div>
      <h1 className="text-center text-4xl font-bold sm:text-5xl">{t(lang, 'welcomeTitle')}</h1>
      <p className="text-center text-lg">{t(lang, 'welcomeText')}</p>
      <Card as="div" className="p-5">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) onStart(name.trim())
          }}
        >
          <label htmlFor="welcome-name" className="font-bold">
            {t(lang, 'nameLabel')}
          </label>
          <input
            id="welcome-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(lang, 'namePlaceholder')}
            maxLength={60}
            autoFocus
            className="min-h-11 border-[3px] border-ink bg-paper px-3 font-sans text-base text-ink focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan"
          />
          <Button type="submit" disabled={!valid}>
            {t(lang, 'start')}
          </Button>
        </form>
      </Card>
    </section>
  )
}
