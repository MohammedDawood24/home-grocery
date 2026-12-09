import en, { type TranslationKey } from './en'
import hi from './hi'
import kn from './kn'
import ur from './ur'

export type Locale = 'en' | 'hi' | 'kn' | 'ur'

export const LOCALES: Record<Locale, { label: string; dir: 'ltr' | 'rtl' }> = {
  en: { label: 'English', dir: 'ltr' },
  hi: { label: 'हिन्दी', dir: 'ltr' },
  kn: { label: 'ಕನ್ನಡ', dir: 'ltr' },
  ur: { label: 'اردو', dir: 'rtl' },
}

const translations: Record<Locale, Record<string, string>> = { en, hi, kn, ur }

export type { TranslationKey }

export function getTranslation(locale: Locale) {
  const dict = translations[locale]
  return function t(key: TranslationKey, vars?: Record<string, string | number>): string {
    let text = dict[key] ?? en[key] ?? key
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll(`{${k}}`, String(v))
      }
    }
    return text
  }
}

const STORAGE_KEY = 'gharlist.locale'

export function getSavedLocale(): Locale {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved && saved in LOCALES) return saved as Locale
  const browserLang = navigator.language.split('-')[0]
  if (browserLang in LOCALES) return browserLang as Locale
  return 'en'
}

export function saveLocale(locale: Locale) {
  localStorage.setItem(STORAGE_KEY, locale)
}
