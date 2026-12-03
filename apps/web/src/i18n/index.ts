import type { Lang } from '../api/types'
import { STRINGS, type StringKey } from './strings'

/** `es-*` → Spanish; anything else (or empty) → English. */
export function detectLang(navigatorLanguage: string): Lang {
  return navigatorLanguage.toLowerCase().startsWith('es') ? 'es' : 'en'
}

export function t(lang: Lang, key: StringKey, vars: Record<string, string | number> = {}): string {
  return STRINGS[lang][key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))
}
