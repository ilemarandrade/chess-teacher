import type { Lang } from '../api/types'
import { t } from '../i18n'
import { IconGlobe, IconHelp } from './icons'

interface Props {
  lang: Lang
  onLang: (l: Lang) => void
  langDisabled?: boolean
  onHelp?: () => void
}

const LANG_NAME: Record<Lang, string> = { es: 'Español', en: 'English' }

// Canvas `.hb`; below md the buttons are icon-only (`.hb.ic`, 44px) and keep their name as screen-reader text.
const HB =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 border-[3px] border-ink bg-paper px-3.5 py-2 font-sans text-sm font-medium text-ink ' +
  'shadow-[3px_3px_0_#1A1512] hover:bg-cream max-md:w-11 max-md:justify-center max-md:px-0 ' +
  'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-paper'

export function Header({ lang, onLang, langDisabled, onHelp }: Props) {
  const other: Lang = lang === 'es' ? 'en' : 'es'
  return (
    <header className="flex flex-wrap items-center gap-2.5 border-b-[3px] border-ink bg-paper px-3.5 py-2.5 md:px-7 md:py-3">
      <div className="flex flex-1 items-center gap-2.5 font-sans text-[20px] font-bold text-ink">
        <span
          aria-hidden="true"
          className="flex size-[34px] items-center justify-center bg-ink text-[22px] leading-none text-cream md:size-[38px] md:text-[26px]"
        >
          {'♞︎'}
        </span>
        <span className="hidden md:inline">{t(lang, 'appTitle')}</span>
      </div>
      <button
        type="button"
        className={HB}
        disabled={langDisabled}
        aria-label={`${t(lang, 'language')}: ${LANG_NAME[lang]}`}
        onClick={() => onLang(other)}
      >
        <IconGlobe className="max-md:size-5" />
        <span className="sr-only md:not-sr-only">{LANG_NAME[lang]}</span>
      </button>
      {onHelp && (
        <button type="button" className={HB} onClick={onHelp}>
          <IconHelp className="max-md:size-5" />
          <span className="sr-only md:not-sr-only">{t(lang, 'help')}</span>
        </button>
      )}
    </header>
  )
}
