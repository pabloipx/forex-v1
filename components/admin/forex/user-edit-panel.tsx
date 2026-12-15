"use client"

import { useState, type FormEvent } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { SmallButton, inputCls } from "./ui"
import { adminAction, refreshAdmin, usd } from "./use-admin"

type Profile = Record<string, string | number | boolean | null>

const PROFILE_FIELDS: { key: string; label: string; type?: string; inputMode?: "tel" | "numeric" | "email"; wide?: boolean }[] = [
  { key: "full_name", label: "Nome completo", wide: true },
  { key: "email", label: "E-mail", type: "email", inputMode: "email", wide: true },
  { key: "phone", label: "Celular", type: "tel", inputMode: "tel" },
  { key: "nickname", label: "Apelido" },
  { key: "document_number", label: "CPF / Documento", inputMode: "numeric" },
  { key: "birth_date", label: "Nascimento", type: "date" },
  { key: "occupation", label: "Profissão" },
  { key: "address_line", label: "Endereço", wide: true },
  { key: "city", label: "Cidade" },
  { key: "state", label: "Estado" },
  { key: "postal_code", label: "CEP", inputMode: "numeric" },
  { key: "country", label: "País" },
]

const str = (v: unknown) => (v == null ? "" : String(v))

function BalanceEditor({ userId, balances, onSaved }: { userId: string; balances: { real: number; demo: number }; onSaved: () => void }) {
  const [isDemo, setIsDemo] = useState(false)
  const current = isDemo ? balances.demo : balances.real
  const [value, setValue] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)

  const target = Number(value.replace(",", "."))
  const valid = value.trim() !== "" && Number.isFinite(target) && target >= 0
  const delta = valid ? target - current : 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid || delta === 0) return
    setBusy(true)
    try {
      await adminAction({ action: "set_balance", userId, isDemo, balance: target, note: note || null })
      toast.success(`Saldo ${isDemo ? "demo" : "real"} definido para ${usd(target)}`)
      setValue("")
      setNote("")
      refreshAdmin("users", "adjustments", "overview")
      onSaved()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const seg = (on: boolean) =>
    cn("h-10 flex-1 rounded-md text-sm font-medium transition-colors", on ? "bg-term-panel text-term-text shadow-sm" : "text-term-muted hover:text-term-text")

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl border border-term-line bg-term-bg p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold">Definir saldo</h3>
          <p className="text-xs leading-relaxed text-term-muted">Digite o valor final. A diferença fica registrada no histórico de ajustes.</p>
        </div>
      </div>

      <div role="radiogroup" aria-label="Conta" className="flex gap-1 rounded-lg bg-term-line/60 p-1">
        <button type="button" role="radio" aria-checked={!isDemo} className={seg(!isDemo)} onClick={() => setIsDemo(false)}>
          Real · {usd(balances.real)}
        </button>
        <button type="button" role="radio" aria-checked={isDemo} className={seg(isDemo)} onClick={() => setIsDemo(true)}>
          Demo · {usd(balances.demo)}
        </button>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-term-muted">Novo saldo (USD)</span>
        <input
          className={cn(inputCls, "h-12 text-lg md:h-11 md:text-lg")}
          inputMode="decimal"
          placeholder={current.toFixed(2)}
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ""))}
        />
      </label>

      <div className="flex flex-wrap gap-2">
        {[0, 100, 500, 1000, 5000].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setValue(String(v))}
            className="h-9 rounded-md border border-term-line px-3 font-mono text-xs text-term-muted transition-colors hover:border-primary hover:text-term-text"
          >
            {usd(v, 0)}
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-term-muted">Motivo (opcional)</span>
        <input className={cn(inputCls, "font-sans")} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: correção de depósito" />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-xs tabular-nums text-term-muted" aria-live="polite">
          {valid && delta !== 0 ? (
            <>
              Diferença: <span className={delta > 0 ? "text-long" : "text-short"}>{`${delta > 0 ? "+" : ""}${usd(delta)}`}</span>
            </>
          ) : (
            "Sem alteração"
          )}
        </p>
        <SmallButton type="submit" tone="accent" disabled={busy || !valid || delta === 0}>
          {busy ? "Salvando..." : "Aplicar saldo"}
        </SmallButton>
      </div>
    </form>
  )
}

function WithdrawLimitEditor({ userId, current, onSaved }: { userId: string; current: number | null; onSaved: () => void }) {
  const [value, setValue] = useState(current != null ? String(current) : "")
  const [busy, setBusy] = useState(false)
  const parsed = Number(value.replace(",", "."))
  const valid = value.trim() !== "" && Number.isFinite(parsed) && parsed > 0
  const changed = valid ? parsed !== current : false
  const { data: limits } = useSWR<{ min_withdraw_usd?: number }>("/api/settings/deposit-methods", (u: string) =>
    fetch(u).then((r) => r.json()),
  )
  const globalMin = limits?.min_withdraw_usd ?? null
  const belowMin = valid && globalMin != null && parsed < globalMin

  const save = async (limit: number | null) => {
    setBusy(true)
    try {
      await adminAction({ action: "set_withdraw_limit", userId, limit })
      toast.success(limit == null ? "Limite de saque removido" : `Limite de saque definido em ${usd(limit)} por saque`)
      if (limit == null) setValue("")
      onSaved()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (valid && changed) save(parsed)
      }}
      className="flex flex-col gap-4 rounded-xl border border-term-line bg-term-bg p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold">Limite de saque</h3>
          <p className="text-xs leading-relaxed text-term-muted">
            Valor máximo que este cliente pode pedir em cada saque. Deixe sem limite para seguir as regras gerais.
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded px-2 py-0.5 text-xs font-medium",
            current != null ? "bg-primary/15 text-primary" : "bg-term-line/60 text-term-muted",
          )}
        >
          {current != null ? `Atual: ${usd(current)}` : "Sem limite"}
        </span>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-term-muted">Máximo por saque (USD)</span>
        <input
          className={cn(inputCls, "h-12 text-lg md:h-11 md:text-lg")}
          inputMode="decimal"
          placeholder="Sem limite"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ""))}
        />
      </label>
      {belowMin && (
        <p className="text-xs leading-relaxed text-short" role="status">
          {`Abaixo do saque mínimo geral (${usd(globalMin!)}): com esse limite o cliente não consegue sacar.`}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {current != null && (
          <SmallButton tone="muted" onClick={() => save(null)} disabled={busy}>
            Remover limite
          </SmallButton>
        )}
        <SmallButton type="submit" tone="accent" disabled={busy || !valid || !changed}>
          {busy ? "Salvando..." : "Salvar limite"}
        </SmallButton>
      </div>
    </form>
  )
}

function RobotLimitEditor({
  userId,
  userName,
  current,
  onSaved,
}: {
  userId: string
  userName: string
  current: number | null
  onSaved: () => void
}) {
  const [value, setValue] = useState(current != null ? String(current) : "")
  const [busy, setBusy] = useState(false)
  const parsed = Number(value.replace(",", "."))
  const valid = value.trim() !== "" && Number.isFinite(parsed) && parsed > 0
  const changed = valid ? parsed !== current : false

  const save = async (limit: number | null) => {
    setBusy(true)
    try {
      await adminAction({ action: "set_robot_limit", userId, limit })
      toast.success(limit == null ? "Limite do robô removido" : `Limite do robô definido em ${usd(limit)}`)
      if (limit == null) setValue("")
      onSaved()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (valid && changed) save(parsed)
      }}
      className="flex flex-col gap-4 rounded-xl border border-term-line bg-term-bg p-4"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">{`Limite do robô de ${userName}`}</h3>
          <span
            className={cn(
              "shrink-0 rounded px-2 py-0.5 text-xs font-medium",
              current != null ? "bg-primary/15 text-primary" : "bg-term-line/60 text-term-muted",
            )}
          >
            {current != null ? usd(current) : "Sem limite"}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-term-muted">
          Vale só para {userName}. O robô não liga se a conta real tiver menos que este valor em dólar. Também é o máximo que ele pode deixar aplicado ao mesmo tempo. A conta demo não usa esse limite. Vazio não trava.
        </p>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-term-muted">Saldo mínimo para ligar o robô (US$)</span>
        <input
          className={cn(inputCls, "h-12 text-base md:h-11")}
          inputMode="decimal"
          placeholder="Sem limite"
          aria-label="Limite do robô em reais"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ""))}
        />
      </label>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {current != null && (
          <SmallButton tone="muted" onClick={() => save(null)} disabled={busy}>
            Remover limite
          </SmallButton>
        )}
        <SmallButton type="submit" tone="accent" disabled={busy || !valid || !changed}>
          {busy ? "Salvando..." : "Salvar limite"}
        </SmallButton>
      </div>
    </form>
  )
}

function ProfileEditor({ userId, profile, onSaved }: { userId: string; profile: Profile; onSaved: () => void }) {
  const initial = Object.fromEntries(PROFILE_FIELDS.map((f) => [f.key, str(profile[f.key]).slice(0, f.type === "date" ? 10 : undefined)]))
  const [form, setForm] = useState<Record<string, string>>(initial)
  const [busy, setBusy] = useState(false)
  const changed = PROFILE_FIELDS.filter((f) => form[f.key] !== initial[f.key])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!changed.length) return
    const patch: Record<string, string | null> = {}
    for (const f of changed) patch[f.key] = form[f.key].trim() || null
    if ("email" in patch && !patch.email) {
      toast.error("O e-mail não pode ficar vazio")
      return
    }
    setBusy(true)
    try {
      await adminAction({ action: "update_profile", userId, profile: patch })
      toast.success("Dados do usuário atualizados")
      refreshAdmin("users")
      onSaved()
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl border border-term-line bg-term-bg p-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-semibold">Dados do usuário</h3>
        <p className="text-xs leading-relaxed text-term-muted">Alterar o e-mail muda também o login do cliente.</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {PROFILE_FIELDS.map((f) => (
          <label key={f.key} className={cn("flex flex-col gap-1.5", f.wide && "sm:col-span-2")}>
            <span className="text-xs text-term-muted">{f.label}</span>
            <input
              className={cn(inputCls, "font-sans", form[f.key] !== initial[f.key] && "border-primary/60")}
              type={f.type ?? "text"}
              inputMode={f.inputMode}
              value={form[f.key]}
              onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
            />
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-term-muted">{changed.length ? `${changed.length} campo(s) alterado(s)` : "Nenhuma alteração"}</p>
        <div className="flex gap-2">
          {changed.length > 0 && (
            <SmallButton tone="muted" onClick={() => setForm(initial)} disabled={busy}>
              Desfazer
            </SmallButton>
          )}
          <SmallButton type="submit" tone="accent" disabled={busy || !changed.length}>
            {busy ? "Salvando..." : "Salvar dados"}
          </SmallButton>
        </div>
      </div>
    </form>
  )
}

export function UserEditPanel({
  userId,
  profile,
  balances,
  onSaved,
}: {
  userId: string
  profile: Profile
  balances: { real: number; demo: number }
  onSaved: () => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <BalanceEditor userId={userId} balances={balances} onSaved={onSaved} />
      <WithdrawLimitEditor
        key={`limit-${profile.withdraw_limit_usd ?? "none"}`}
        userId={userId}
        current={profile.withdraw_limit_usd != null ? Number(profile.withdraw_limit_usd) : null}
        onSaved={onSaved}
      />
      <RobotLimitEditor
        key={`robot-${profile.robot_limit_brl ?? "none"}`}
        userId={userId}
        userName={String(profile.full_name || profile.email || "este usuário")}
        current={profile.robot_limit_brl != null ? Number(profile.robot_limit_brl) : null}
        onSaved={onSaved}
      />
      <ProfileEditor key={JSON.stringify(profile)} userId={userId} profile={profile} onSaved={onSaved} />
    </div>
  )
}
