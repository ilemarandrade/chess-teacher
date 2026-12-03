import { useState } from 'react'
import type { Lang } from '../api/types'
import { t } from '../i18n'

export function Welcome({ lang, onStart }: { lang: Lang; onStart: (name: string) => void }) {
  const [name, setName] = useState('')
  const valid = name.trim().length > 0
  return (
    <section className="card">
      <h1>{t(lang, 'welcomeTitle')}</h1>
      <p>{t(lang, 'welcomeText')}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onStart(name.trim())
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t(lang, 'namePlaceholder')}
          maxLength={60}
          autoFocus
        />
        <button type="submit" disabled={!valid}>
          {t(lang, 'start')}
        </button>
      </form>
    </section>
  )
}
