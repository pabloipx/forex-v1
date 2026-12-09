"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Toaster } from "sonner"
import { BadgeCheck, LayoutGrid, SlidersHorizontal, UserRound, KeyRound } from "lucide-react"
import { ExchangeTopbar } from "@/components/deposit/exchange-topbar"
import { cn } from "@/lib/utils"
import { useProfile } from "./use-profile"
import { OverviewTab } from "./overview-tab"
import { PersonalTab } from "./personal-tab"
import { PreferencesTab } from "./preferences-tab"
import { SecurityTab } from "./security-tab"

const TABS = [
  { id: "overview", label: "Visão geral", icon: LayoutGrid },
  { id: "personal", label: "Dados pessoais", icon: UserRound },
  { id: "prefs", label: "Preferências", icon: SlidersHorizontal },
  { id: "security", label: "Segurança", icon: KeyRound },
] as const

type TabId = (typeof TABS)[number]["id"]

export function ProfileView() {
  const { profile, unauthorized, error, isLoading, save } = useProfile()
  const requestedTab = useSearchParams().get("tab")
  const [tab, setTab] = useState<TabId>(TABS.some((t) => t.id === requestedTab) ? (requestedTab as TabId) : "overview")

  const name = profile?.nickname || profile?.full_name || profile?.email?.split("@")[0] || ""
  const initials = name.slice(0, 2).toUpperCase()

  return (
    <div className="min-h-dvh bg-white font-sans text-[#121214]">
      <ExchangeTopbar />

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
        {isLoading && <p className="text-sm text-[#81858c]">Carregando perfil...</p>}
        {unauthorized && (
          <div className="flex flex-col items-center gap-3 rounded-md border border-[#e6e8eb] bg-white p-10 text-center">
            <p className="text-sm text-[#81858c]">Faça login para acessar seu perfil.</p>
            <Link href="/auth/login" className="rounded bg-[#121214] px-5 py-2 text-sm font-semibold text-white">
              Entrar
            </Link>
          </div>
        )}
        {error && !unauthorized && <p className="text-sm text-[#dc2626]">{(error as Error).message}</p>}

        {profile && (
          <>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex size-14 items-center justify-center rounded-full bg-[#121214] text-lg font-bold text-white" aria-hidden>
                {initials}
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h1 className="flex items-center gap-2 text-xl font-semibold">
                  <span className="truncate">{profile.full_name || name}</span>
                  {profile.kyc_status === "approved" && <BadgeCheck className="size-5 text-[#16a34a]" aria-label="Verificado" />}
                </h1>
                <p className="truncate text-sm text-[#81858c]">
                  {profile.email}
                  {profile.testMode && " · modo teste"}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-6 md:flex-row">
              <nav aria-label="Seções do perfil" className="flex shrink-0 gap-1 overflow-x-auto md:w-52 md:flex-col">
                {TABS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    aria-current={tab === id ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2 whitespace-nowrap rounded px-3 py-2 text-left text-sm",
                      tab === id ? "bg-[#f3f5f7] font-semibold text-[#121214]" : "text-[#81858c] hover:text-[#121214]",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {label}
                  </button>
                ))}
              </nav>
              <div className="min-w-0 flex-1">
                {tab === "overview" && <OverviewTab profile={profile} />}
                {tab === "personal" && <PersonalTab key={profile.id} profile={profile} onSave={save} />}
                {tab === "prefs" && <PreferencesTab prefs={profile.preferences} onSave={save} />}
                {tab === "security" && <SecurityTab profile={profile} />}
              </div>
            </div>
          </>
        )}
      </main>
      <Toaster theme="light" position="top-center" richColors />
    </div>
  )
}
