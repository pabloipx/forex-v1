"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Toaster, toast } from "sonner"
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BadgeCheck,
  History,
  KeyRound,
  LayoutGrid,
  SlidersHorizontal,
  UserRound,
} from "lucide-react"
import { ExchangeTopbar } from "@/components/deposit/exchange-topbar"
import { cn } from "@/lib/utils"
import { useProfile } from "./use-profile"
import { ProfileAvatar } from "./profile-avatar"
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

const actionCls = "flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-semibold md:flex-none"

export function ProfileView() {
  const { profile, unauthorized, error, isLoading, save, uploadAvatar, removeAvatar } = useProfile()
  const requestedTab = useSearchParams().get("tab")
  const [tab, setTab] = useState<TabId>(TABS.some((t) => t.id === requestedTab) ? (requestedTab as TabId) : "overview")
  const [avatarBusy, setAvatarBusy] = useState(false)

  const name = profile?.nickname || profile?.full_name || profile?.email?.split("@")[0] || ""
  const initials = name.slice(0, 2).toUpperCase()
  const verified = profile?.kyc_status === "approved" || !!profile?.is_verified
  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
    : null

  const changeAvatar = async (action: () => Promise<void>, done: string) => {
    setAvatarBusy(true)
    try {
      await action()
      toast.success(done)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setAvatarBusy(false)
    }
  }

  return (
    <div className="min-h-dvh bg-white font-sans text-[#121214]">
      <ExchangeTopbar />

      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 md:py-10">
        {isLoading && <p className="text-sm text-[#81858c]">Carregando perfil...</p>}
        {unauthorized && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-[#e6e8eb] p-10 text-center">
            <p className="text-sm text-[#81858c]">Faça login para acessar seu perfil.</p>
            <Link href="/auth/login" className="flex h-11 items-center rounded-lg bg-[#121214] px-5 text-sm font-semibold text-white">
              Entrar
            </Link>
          </div>
        )}
        {error && !unauthorized && <p className="text-sm text-[#dc2626]">{(error as Error).message}</p>}

        {profile && (
          <>
            <section aria-label="Sua conta" className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <ProfileAvatar
                  src={profile.avatar_url}
                  initials={initials}
                  busy={avatarBusy}
                  disabled={profile.testMode}
                  onPick={(image) => changeAvatar(() => uploadAvatar(image), "Foto de perfil atualizada")}
                />
                <div className="flex min-w-0 flex-col gap-1">
                  <h1 className="flex items-center gap-1.5 text-xl font-bold md:text-2xl">
                    <span className="truncate">{profile.full_name || name}</span>
                    {verified && <BadgeCheck className="size-5 shrink-0 text-[#16a34a]" aria-label="Conta verificada" />}
                  </h1>
                  <p className="truncate text-sm text-[#81858c]">
                    {profile.email}
                    {profile.testMode && " · modo teste"}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 text-xs text-[#81858c]">
                    {memberSince && <span>{`Na Kryptobit desde ${memberSince}`}</span>}
                    {profile.avatar_url && (
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={() => changeAvatar(removeAvatar, "Foto de perfil removida")}
                        className="-my-3 py-3 font-medium text-[#121214] underline underline-offset-2 disabled:opacity-50"
                      >
                        Remover foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <Link href="/deposit" className={cn(actionCls, "bg-[#121214] text-white hover:opacity-90")}>
                  <ArrowDownToLine className="size-4" aria-hidden="true" /> Depositar
                </Link>
                <Link href="/withdraw" className={cn(actionCls, "border border-[#e6e8eb] hover:bg-[#f7f8fa]")}>
                  <ArrowUpFromLine className="size-4" aria-hidden="true" /> Sacar
                </Link>
                <Link href="/transactions" className={cn(actionCls, "border border-[#e6e8eb] hover:bg-[#f7f8fa]")}>
                  <History className="size-4" aria-hidden="true" /> Histórico
                </Link>
              </div>
            </section>

            <nav
              aria-label="Seções do perfil"
              className="-mx-4 flex gap-1 overflow-x-auto border-b border-[#e6e8eb] px-4 md:mx-0 md:px-0"
            >
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  aria-current={tab === id ? "page" : undefined}
                  className={cn(
                    "-mb-px flex h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm",
                    tab === id
                      ? "border-[#121214] font-semibold text-[#121214]"
                      : "border-transparent text-[#81858c] hover:text-[#121214]",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>

            <div className="min-w-0">
              {tab === "overview" && <OverviewTab profile={profile} onEditProfile={() => setTab("personal")} />}
              {tab === "personal" && <PersonalTab key={profile.id} profile={profile} onSave={save} />}
              {tab === "prefs" && <PreferencesTab prefs={profile.preferences} onSave={save} />}
              {tab === "security" && <SecurityTab profile={profile} />}
            </div>
          </>
        )}
      </main>
      <Toaster theme="light" position="top-center" richColors />
    </div>
  )
}
