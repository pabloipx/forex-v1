"use client"

import { useState } from "react"
import { Check, Globe } from "lucide-react"
import { LOCALES, LOCALE_LABELS, type Locale } from "@/lib/i18n/locale"
import { cn } from "@/lib/utils"
import { useLocale } from "./locale-provider"

export function LanguagePicker({
  variant = "list",
  onPicked,
}: {
  variant?: "list" | "inline"
  onPicked?: () => void
}) {
  const { locale, setLocale, t } = useLocale()

  const pick = (next: Locale) => {
    setLocale(next)
    onPicked?.()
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
              "flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm",
              locale === code ? "font-semibold" : "opacity-70 hover:bg-black/5 hover:opacity-100",
            )}
        >
          {LOCALE_LABELS[code]}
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
