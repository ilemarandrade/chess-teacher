import type { Lang } from '../api/types'
import { t } from '../i18n'

interface Props {
  lang: Lang
  onLang: (l: Lang) => void
  onHelp?: () => void
  langDisabled?: boolean
  /** Voices the browser offers for `lang`; the picker is hidden when there are none. */
  voices?: string[]
  voiceName?: string
  onVoice?: (name: string | undefined) => void
  onTestVoice?: () => void
}

export function Header({ lang, onLang, onHelp, langDisabled, voices = [], voiceName, onVoice, onTestVoice }: Props) {
  return (
    <header>
      <strong>{t(lang, 'appTitle')}</strong>
      <span>
        <select aria-label={t(lang, 'language')} value={lang} disabled={langDisabled} onChange={(e) => onLang(e.target.value as Lang)}>
          <option value="es">Español</option>
          <option value="en">English</option>
        </select>
        {voices.length > 0 && onVoice && (
          <>
            <select aria-label={t(lang, 'voice')} value={voiceName ?? ''} onChange={(e) => onVoice(e.target.value || undefined)}>
              <option value="">{t(lang, 'voiceAuto')}</option>
              {voices.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
            <button onClick={onTestVoice}>{t(lang, 'voiceTest')}</button>
          </>
        )}
        {onHelp && <button onClick={onHelp}>{t(lang, 'help')}</button>}
      </span>
    </header>
  )
}
