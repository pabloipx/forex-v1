export const LOCALES = ["pt", "en", "es"] as const
export type Locale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE: Locale = "pt"
export const LOCALE_COOKIE = "kb-locale"

export const LOCALE_LABELS: Record<Locale, string> = {
  pt: "Português",
  en: "English",
  es: "Español",
}

export const LOCALE_HTML: Record<Locale, string> = {
  pt: "pt-BR",
  en: "en",
  es: "es",
}

export function parseLocale(value?: string | null): Locale {
  return value === "en" || value === "es" ? value : DEFAULT_LOCALE
}

export function writeLocaleCookie(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`
}
