import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { getTranslation, getSavedLocale, saveLocale, LOCALES, type Locale, type TranslationKey } from '../i18n'

type TFn = (key: TranslationKey, vars?: Record<string, string | number>) => string

interface I18nValue {
  locale: Locale
  setLocale: (l: Locale) => void
  t: TFn
  dir: 'ltr' | 'rtl'
}

const I18nContext = createContext<I18nValue>(null!)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getSavedLocale)

  const setLocale = useCallback((l: Locale) => {
    saveLocale(l)
    setLocaleState(l)
  }, [])

  const t = useCallback<TFn>(
    (key, vars) => getTranslation(locale)(key, vars),
    [locale],
  )

  const dir = LOCALES[locale].dir

  useEffect(() => {
    document.documentElement.dir = dir
    document.documentElement.lang = locale
  }, [locale, dir])

  return (
    <I18nContext.Provider value={{ locale, setLocale, t, dir }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n() {
  return useContext(I18nContext)
}
