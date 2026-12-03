import type { Lang } from '../api/types'
import { t } from '../i18n'
import { Button } from './Button'

interface Props {
  lang: Lang
  onLang: (l: Lang) => void
  langDisabled?: boolean
  onHelp?: () => void
}

export function Header({ lang, onLang, langDisabled, onHelp }: Props) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-ink bg-cream px-4 py-3">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="grid size-11 place-items-center border-[3px] border-ink bg-brown text-2xl text-cream">
          ♞
        </span>
        <strong className="font-sans text-xl text-ink">{t(lang, 'appTitle')}</strong>
      </div>
      <div className="flex items-center gap-2">
        <select
          aria-label={t(lang, 'language')}
          value={lang}
          disabled={langDisabled}
          onChange={(e) => onLang(e.target.value as Lang)}
          className="min-h-11 border-[3px] border-ink bg-paper px-2 font-sans font-bold text-ink focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan disabled:opacity-50"
        >
          <option value="es">Español</option>
          <option value="en">English</option>
        </select>
        {onHelp && (
          <Button variant="secondary" size="sm" onClick={onHelp}>
            {t(lang, 'help')}
          </Button>
        )}
      </div>
    </header>
  )
}
