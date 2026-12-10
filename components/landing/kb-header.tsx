"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronDown, Globe, Menu, X } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { LanguagePicker } from "@/components/i18n/language-picker"
import { useLocale } from "@/components/i18n/locale-provider"

const NAV = [
  { href: "#mercados", key: "nav.markets" },
  { href: "/futures", key: "nav.trade" },
  { href: "#ganhe", key: "nav.earn" },
  { href: "#institucional", key: "nav.institutional" },
] as const

const MORE = [
  { href: "/deposit", key: "nav.deposit" },
  { href: "/withdraw", key: "nav.withdraw" },
  { href: "/transactions", key: "nav.transactions" },
  { href: "/kyc", key: "nav.verification" },
] as const

export function KbHeader() {
  const { t } = useLocale()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const [langOpen, setLangOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-colors duration-300",
        scrolled || open ? "border-b border-lp-line bg-lp-bg/90 backdrop-blur-md" : "bg-transparent",
      )}
    >
      <div className="mx-auto flex h-19 max-w-7xl items-center justify-between gap-6 px-6">
        <div className="flex items-center gap-10">
          <Link href="/" aria-label={t("nav.home")} className="shrink-0">
            <img src="/images/kryptobit-logo-dark.png" alt="Kryptobit" width={1525} height={493} className="h-9 w-auto" />
          </Link>
          <nav aria-label="Navegação principal" className="hidden items-center gap-8 lg:flex">
            {NAV.map((n) => (
              <Link
                key={n.key}
                href={n.href}
                className="text-[15px] font-medium text-lp-ink/80 transition-colors hover:text-lp-primary"
              >
                {t(n.key)}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-1 text-[15px] font-medium text-lp-ink/80 outline-none transition-colors hover:text-lp-primary">
                {t("nav.more")} <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="border-lp-line bg-lp-bg text-lp-ink">
                {MORE.map((m) => (
                  <DropdownMenuItem key={m.href} asChild className="cursor-pointer focus:bg-lp-soft focus:text-lp-primary">
                    <Link href={m.href}>{t(m.key)}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/auth/login"
            className="inline-flex rounded-lg bg-lp-bg px-4 py-2 text-sm font-semibold text-lp-ink shadow-sm ring-1 ring-lp-line transition-colors hover:bg-lp-soft sm:px-5 sm:py-2.5 sm:text-[15px]"
          >
            {t("nav.login")}
          </Link>
          <Link
            href="/auth/sign-up"
            className="hidden rounded-lg bg-lp-primary px-5 py-2.5 text-[15px] font-semibold text-lp-bg shadow-md shadow-lp-primary/25 transition-colors hover:bg-lp-navy sm:inline-flex"
          >
            {t("nav.signup")}
          </Link>
          <div className="relative hidden sm:block">
            <button
              type="button"
              aria-label={t("nav.language")}
              aria-expanded={langOpen}
              onClick={() => setLangOpen((v) => !v)}
              className="inline-flex p-2 text-lp-ink"
            >
              <Globe className="h-5 w-5" aria-hidden="true" />
            </button>
            {langOpen ? (
              <div className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-lp-line bg-lp-bg p-1 shadow-lg">
                <LanguagePicker onPicked={() => setLangOpen(false)} />
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="inline-flex p-2 text-lp-ink lg:hidden"
            aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")}
            aria-expanded={open}
            aria-controls="kb-mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {open && (
        <div id="kb-mobile-menu" className="border-t border-lp-line bg-lp-bg px-6 pb-6 lg:hidden">
          <nav aria-label="Navegação mobile" className="flex flex-col py-2">
            {[...NAV, ...MORE].map((n) => (
              <Link
                key={n.key}
                href={n.href}
                onClick={() => setOpen(false)}
                className="border-b border-lp-line py-3.5 text-base font-medium text-lp-ink"
              >
                {t(n.key)}
              </Link>
            ))}
          </nav>
          <div className="mt-3 rounded-xl border border-lp-line p-1">
            <LanguagePicker onPicked={() => setOpen(false)} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Link href="/auth/login" className="rounded-lg py-3 text-center font-semibold text-lp-ink ring-1 ring-lp-line">
              {t("nav.login")}
            </Link>
            <Link href="/auth/sign-up" className="rounded-lg bg-lp-primary py-3 text-center font-semibold text-lp-bg">
              {t("nav.signup")}
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}
