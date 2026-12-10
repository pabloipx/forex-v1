"use client"

import { useState } from "react"
import { Check, Globe } from "lucide-react"
import { LOCALES, LOCALE_LABELS, type Locale } from "@/lib/i18n/locale"
import { cn } from "@/lib/utils"
import { useLocale } from "./locale-provider"

const REGION: Record<Locale, string> = {
  pt: "Brasil",
  en: "United States",
  es: "España",
}

export function LanguagePicker({
  variant = "list",
  onPicked,
}: {
  variant?: "list" | "inline" | "cards"
  onPicked?: () => void
}) {
  const { locale, setLocale, t } = useLocale()

  const pick = (next: Locale) => {
    setLocale(next)
    onPicked?.()
  }

  if (variant === "cards") {
    return (
      <div role="radiogroup" aria-label={t("nav.language")} className="grid grid-cols-3 gap-2">
        {LOCALES.map((code) => {
          const on = locale === code
          return (
            <button
              key={code}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(code)}
              className={cn(
                "flex min-h-20 flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors",
                on ? "border-[#2190ff] bg-[#2190ff]/10" : "border-[#e6e8eb] bg-white hover:bg-[#f7f8fa]",
              )}
            >
              <span className={cn("text-[11px] font-semibold tracking-wide", on ? "text-[#2190ff]" : "text-[#81858c]")}>
                {code.toUpperCase()}
              </span>
              <span className="flex w-full items-end justify-between gap-1">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-[#121214]">{LOCALE_LABELS[code]}</span>
                  <span className="truncate text-[11px] text-[#81858c]">{REGION[code]}</span>
                </span>
                {on ? <Check className="size-4 shrink-0 text-[#2190ff]" aria-hidden="true" /> : null}
              </span>
            </button>
          )
        })}
      </div>
    )
  }

  if (variant === "inline") {
    return (
      <div role="radiogroup" aria-label={t("nav.language")} className="flex gap-1 rounded-lg bg-[#f3f5f7] p-1">
        {LOCALES.map((code) => (
          <button
            key={code}
            type="button"
            role="radio"
            aria-checked={locale === code}
            onClick={() => pick(code)}
            className={cn(
              "h-8 rounded-md px-2.5 text-xs font-semibold",
              locale === code ? "bg-white text-[#121214] shadow-sm" : "text-[#81858c] hover:text-[#121214]",
            )}
          >
            {code.toUpperCase()}
          </button>
        ))}
      </div>
    )
  }

  return (
    <div role="menu" aria-label={t("nav.language")} className="flex flex-col py-1">
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          role="menuitemradio"
          aria-checked={locale === code}
          onClick={() => pick(code)}
          className={cn(
            "flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm",
            locale === code ? "bg-[#2190ff]/10 font-semibold text-[#121214]" : "text-[#81858c] hover:bg-[#f7f8fa] hover:text-[#121214]",
          )}
        >
          <span className="flex flex-col">
            <span>{LOCALE_LABELS[code]}</span>
            <span className="text-[11px] font-normal text-[#81858c]">{REGION[code]}</span>
          </span>
          {locale === code ? <Check className="size-4 text-[#2190ff]" aria-hidden="true" /> : null}
        </button>
      ))}
    </div>
  )
}

export function LanguageMenuButton({ className }: { className?: string }) {
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  return (
    <div className={cn("relative", className)}>
      <button
        type="button"
        aria-label={t("nav.language")}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center text-gray-700"
      >
        <Globe className="h-5 w-5" aria-hidden="true" />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-[#e6e8eb] bg-white p-1 shadow-lg">
          <LanguagePicker onPicked={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  )
}
