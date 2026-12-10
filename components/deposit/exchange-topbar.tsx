"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import {
  Bell,
  ChevronDown,
  ClipboardList,
  Globe,
  LogOut,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { LanguagePicker } from "@/components/i18n/language-picker"
import { useLocale } from "@/components/i18n/locale-provider"

const BLUE = "#2190ff"

interface Ticket {
  unread_user?: boolean
}

interface ProfileResponse {
  profile?: {
    email?: string
    full_name?: string | null
    nickname?: string | null
    avatar_url?: string | null
  }
}

const jsonFetcher = (url: string) => fetch(url).then((r) => r.json())

const assetHrefs = [
  { href: "/trade", key: "nav.negotiate" },
  { href: "/futures", key: "nav.futures" },
  { href: "/invest", key: "nav.invest" },
  { href: "/transactions", key: "nav.history" },
  { href: "/withdraw", key: "nav.withdraw" },
] as const

const accountHrefs = [
  { href: "/profile", key: "nav.profile", icon: User },
  { href: "/settings", key: "nav.settings", icon: Settings },
  { href: "/kyc", key: "nav.verification", icon: ShieldCheck },
] as const

type MenuId = "assets" | "profile" | "lang"

export function ExchangeTopbar() {
  const router = useRouter()
  const { t } = useLocale()
  const [open, setOpen] = useState<MenuId | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const { data: tickets } = useSWR<{ tickets?: Ticket[] }>("/api/support/tickets", jsonFetcher, {
    revalidateOnFocus: false,
  })
  const { data: profileData } = useSWR<ProfileResponse>("/api/futures/profile", jsonFetcher, {
    revalidateOnFocus: false,
  })

  const unread = (tickets?.tickets ?? []).filter((ticket) => ticket.unread_user).length
  const profile = profileData?.profile
  const displayName = profile?.nickname || profile?.full_name || profile?.email || t("nav.account")

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(null)
    window.addEventListener("scroll", close, { passive: true })
    return () => window.removeEventListener("scroll", close)
  }, [open])

  async function signOut() {
    setSigningOut(true)
    await createClient().auth.signOut().catch(() => null)
    router.replace("/auth/login")
    router.refresh()
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#f0f1f3] bg-white">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-end gap-1 px-4 sm:gap-2 sm:px-8">
        <Link
          href="/deposit"
          aria-current="page"
          className="mr-1 inline-flex h-8 items-center rounded-full px-4 text-sm font-semibold text-white"
          style={{ backgroundColor: BLUE }}
        >
          {t("nav.deposit")}
        </Link>

        <div className="relative">
          <button
            type="button"
            aria-expanded={open === "assets"}
            aria-haspopup="menu"
            onClick={() => setOpen(open === "assets" ? null : "assets")}
            className="inline-flex h-9 items-center gap-1 rounded-full px-2 text-sm font-medium text-[#121214] hover:bg-[#f7f8fa]"
          >
            {t("nav.assets")}
            <ChevronDown className="h-4 w-4 text-[#81858c]" aria-hidden="true" />
          </button>
          {open === "assets" ? (
            <Menu onClose={() => setOpen(null)}>
              {assetHrefs.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  className="block rounded-md px-3 py-2 text-sm text-[#121214] hover:bg-[#f7f8fa]"
                  onClick={() => setOpen(null)}
                >
                  {t(item.key)}
                </Link>
              ))}
            </Menu>
          ) : null}
        </div>

        <div className="relative">
          <button
            type="button"
            aria-label={t("nav.profile")}
            aria-expanded={open === "profile"}
            aria-haspopup="menu"
            onClick={() => setOpen(open === "profile" ? null : "profile")}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#81858c] hover:bg-[#f7f8fa]"
          >
            {profileData?.profile?.avatar_url ? (
              <img src={profileData.profile.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#eef0f3]">
                <User className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
          </button>
          {open === "profile" ? (
            <Menu onClose={() => setOpen(null)} align="end">
              <p className="truncate px-3 py-2 text-xs text-[#81858c]">{displayName}</p>
              {accountHrefs.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-[#121214] hover:bg-[#f7f8fa]"
                  onClick={() => setOpen(null)}
                >
                  <item.icon className="h-4 w-4 text-[#81858c]" aria-hidden="true" />
                  {t(item.key)}
                </Link>
              ))}
              <button
                type="button"
                role="menuitem"
                onClick={signOut}
                disabled={signingOut}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-[#121214] hover:bg-[#f7f8fa] disabled:opacity-50"
              >
                <LogOut className="h-4 w-4 text-[#81858c]" aria-hidden="true" />
                {signingOut ? t("nav.signingOut") : t("nav.signOut")}
              </button>
            </Menu>
          ) : null}
        </div>

        <Link
          href="/suporte"
          aria-label={unread ? `Notificações, ${unread} não lidas` : "Notificações"}
          className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#121214] hover:bg-[#f7f8fa]"
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unread > 0 ? (
            <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f6465d] px-1 text-[10px] font-semibold leading-none text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Link>

        <Link
          href="/transactions"
          aria-label="Ordens e transações"
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#121214] hover:bg-[#f7f8fa]"
        >
          <ClipboardList className="h-5 w-5" aria-hidden="true" />
        </Link>

        <div className="relative">
          <button
            type="button"
            aria-label={t("nav.language")}
            aria-expanded={open === "lang"}
            aria-haspopup="menu"
            onClick={() => setOpen(open === "lang" ? null : "lang")}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#121214] hover:bg-[#f7f8fa]"
          >
            <Globe className="h-5 w-5" aria-hidden="true" />
          </button>
          {open === "lang" ? (
            <Menu onClose={() => setOpen(null)} align="end">
              <LanguagePicker onPicked={() => setOpen(null)} />
              <Link
                href="/settings"
                role="menuitem"
                className="block rounded-md px-3 py-2 text-sm text-[#81858c] hover:bg-[#f7f8fa]"
                onClick={() => setOpen(null)}
              >
                {t("nav.accountPrefs")}
              </Link>
            </Menu>
          ) : null}
        </div>
      </div>
    </header>
  )
}

function Menu({
  children,
  onClose,
  align = "start",
}: {
  children: ReactNode
  onClose: () => void
  align?: "start" | "end"
}) {
  return (
    <>
      <button type="button" aria-label="Fechar menu" className="fixed inset-0 z-40 cursor-default" onClick={onClose} />
      <div
        role="menu"
        className={`absolute top-full z-50 mt-1 min-w-44 rounded-xl border border-[#e6e8eb] bg-white p-1 shadow-lg ${align === "end" ? "right-0" : "left-0"}`}
      >
        {children}
      </div>
    </>
  )
}
