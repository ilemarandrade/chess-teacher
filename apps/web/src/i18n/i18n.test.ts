import { describe, expect, it } from 'vitest'
import { detectLang, t } from './index'
import { STRINGS } from './strings'

describe('i18n', () => {
  it('detects Spanish from any es-* browser language, English otherwise', () => {
    expect(detectLang('es-MX')).toBe('es')
    expect(detectLang('es')).toBe('es')
    expect(detectLang('en-US')).toBe('en')
    expect(detectLang('fr')).toBe('en')
    expect(detectLang('')).toBe('en')
  })

  it('has the same keys in es and en', () => {
    expect(Object.keys(STRINGS.en).sort()).toEqual(Object.keys(STRINGS.es).sort())
  })

  it('interpolates {vars}', () => {
    expect(t('es', 'modulesProgressLabel', { done: 2, total: 5 })).toBe('2 de 5 módulos completados')
    expect(t('en', 'modulesProgressLabel', { done: 2, total: 5 })).toBe('2 of 5 modules completed')
  })
})
