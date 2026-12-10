"use client"

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import { DEFAULT_LOCALE, LOCALE_HTML, parseLocale, writeLocaleCookie, type Locale } from "@/lib/i18n/locale"
import { translate } from "@/lib/i18n/messages"

const LocaleContext = createContext<{
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (path: string) => string
}>({
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  t: (path) => translate(DEFAULT_LOCALE, path),
})

export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(parseLocale(initialLocale))

  const setLocale = useCallback((next: Locale) => {
    const locale = parseLocale(next)
    writeLocaleCookie(locale)
    document.documentElement.lang = LOCALE_HTML[locale]
    setLocaleState(locale)
  }, [])

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: (path: string) => translate(locale, path),
    }),
    [locale, setLocale],
  )

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  return useContext(LocaleContext)
}
