import type { Lang } from '../api/types'
import { t } from '../i18n'

export function Header({ lang, onLang, onHelp, langDisabled }: { lang: Lang; onLang: (l: Lang) => void; onHelp?: () => void; langDisabled?: boolean }) {
  return (
    <header>
      <strong>{t(lang, 'appTitle')}</strong>
      <span>
        <select aria-label={t(lang, 'language')} value={lang} disabled={langDisabled} onChange={(e) => onLang(e.target.value as Lang)}>
          <option value="es">Español</option>
          <option value="en">English</option>
        </select>
        {onHelp && <button onClick={onHelp}>{t(lang, 'help')}</button>}
      </span>
    </header>
  )
}
