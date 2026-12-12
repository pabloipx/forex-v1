"use client"

import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import useSWR from "swr"
import { Toaster, toast } from "sonner"
import { ArrowLeft, Settings2 } from "lucide-react"
import { getMarket, formatPrice } from "@/lib/futures/markets"
import { AssetIcon } from "@/components/futures/asset-icon"
import { cn } from "@/lib/utils"
import { GrokOrbit } from "./grok-orbit"
import { GrokChart } from "./grok-chart"
import { GrokLog } from "./grok-log"
import { GrokSettingsDialog } from "./grok-settings"
import { GrokMinDepositDialog } from "./grok-min-deposit-dialog"
import type { GrokSettings, GrokSnapshot } from "./types"
import { pair, signedUsd, usd } from "./types"
import { DEFAULT_GROK_MIN_BALANCE_USD } from "@/lib/iagrok/constants"

/** Logo do Grok Bot: mascote branco dentro de um quadrado escuro arredondado (como no app original). */
function GrokLogo({ size }: { size: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[28%] bg-gradient-to-b from-[#2a2d33] to-gk-ink shadow-[0_4px_12px_rgba(15,23,42,0.25)]"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="relative overflow-hidden rounded-full" style={{ width: size * 0.74, height: size * 0.74 }}>
        <Image src="/images/grok-mascot.webp" alt="" fill sizes={`${size}px`} className="scale-[1.42] object-cover" />
      </span>
    </span>
  )
}

class AuthError extends Error {}
const fetcher = async (url: string): Promise<GrokSnapshot> => {
  const res = await fetch(url, { cache: "no-store" })
  if (res.status === 401) throw new AuthError()
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Erro ao carregar o robô")
  return res.json()
}

async function send(body: unknown): Promise<GrokSnapshot> {
  const res = await fetch("/api/iagrok", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(json?.error || "Não foi possível falar com o robô")
  return json
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "green" | "red" }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-gk-line py-2.5 last:border-0">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-gk-muted">{label}</span>
      <span className={cn("font-mono text-xl font-bold tabular-nums", tone === "green" ? "text-gk-green" : tone === "red" ? "text-gk-red" : "text-gk-ink")}>{value}</span>
    </div>
  )
}

function uptime(from: string | null) {
  if (!from) return "--"
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(from)) / 60000))
  return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`
}

export function GrokDesk() {
  const { data, error, mutate, isLoading } = useSWR<GrokSnapshot>("/api/iagrok", fetcher, { refreshInterval: 3000, keepPreviousData: true })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [minDepositOpen, setMinDepositOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const running = data?.running ?? false
  const stats = data?.stats ?? {}
  const focus = stats.focus ?? data?.positions[0]?.symbol ?? "BTCUSDT"
  const focusMarket = getMarket(focus)
  const focusCandidate = stats.candidates?.find((c) => c.symbol === focus)
  const perf = data?.performance
  const openPnlCount = data?.positions.length ?? 0
  const side = stats.focusSide ?? focusCandidate?.side ?? null

  const header = useMemo(
    () =>
      [
        `${data?.settings.account === "real" ? "REAL" : "DEMO"}`,
        `${stats.scanned ?? 0} scans`,
        `${data?.settings.universe ?? 30} ativos`,
        running ? `ligado há ${uptime(data?.startedAt ?? null)}` : "desligado",
      ].join(" · "),
    [data, stats.scanned, running],
  )

  const realBalance = data?.balances.real ?? 0
  const gate = data?.gate ?? { enabled: true, minUsd: DEFAULT_GROK_MIN_BALANCE_USD }
  const canStartGrok = !gate.enabled || realBalance >= gate.minUsd

  const submit = async (settings: GrokSettings, start: boolean, confirmReal: boolean) => {
    if (start && !canStartGrok) {
      setSettingsOpen(false)
      setMinDepositOpen(true)
      return
    }
    const next = await send(start ? { action: "start", settings, confirmReal } : { action: "save", settings })
    await mutate(next, { revalidate: false })
    toast.success(start ? "Robô ligado. Primeira varredura feita." : "Configuração salva")
  }

  const toggle = async () => {
    if (!data) return
    if (!running) {
      if (canStartGrok) setSettingsOpen(true)
      else setMinDepositOpen(true)
      return
    }
    setBusy(true)
    try {
      await mutate(await send({ action: "stop" }), { revalidate: false })
      toast("Robô desligado. As posições abertas continuam com TP e SL.")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (error instanceof AuthError) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-gk-bg px-4 text-center text-gk-ink">
        <GrokLogo size={88} />
        <h1 className="text-xl font-bold">Grok Bot Trading Desk</h1>
        <p className="max-w-sm text-sm leading-relaxed text-gk-muted">Entre na sua conta para configurar e ligar o robô.</p>
        <Link href="/auth/login?next=/iagrok" className="h-11 rounded-xl bg-gk-ink px-6 text-sm font-bold leading-[2.75rem] text-gk-card">
          Entrar
        </Link>
      </main>
    )
  }

  return (
    <div className="min-h-dvh bg-gk-bg font-sans text-gk-ink">
      <Toaster position="top-center" richColors />
      <div className="mx-auto flex max-w-6xl flex-col gap-3 p-3 md:gap-4 md:p-5">
        <section className="flex flex-col gap-4 rounded-3xl bg-gk-card p-4 shadow-[0_1px_3px_rgba(15,23,42,0.08)] md:p-6">
          <header className="flex flex-wrap items-start gap-3">
            <Link
              href="/futures"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-gk-line px-3 text-sm font-medium text-gk-muted hover:text-gk-ink"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Voltar
            </Link>
            <div className="flex min-w-0 items-center gap-3">
              <GrokLogo size={48} />
              <div className="flex min-w-0 flex-col">
                <h1 className="text-lg font-extrabold leading-tight tracking-tight md:text-2xl">
                  Grok Bot <span className="text-gk-blue">Trading Desk</span>
                </h1>
                <p className="truncate font-mono text-[11px] text-gk-muted">{header}</p>
              </div>
            </div>
            <div className="ml-auto flex flex-col items-end">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-gk-muted">{`Saldo ${data?.settings.account === "real" ? "real" : "demo"}`}</span>
              <span className="font-mono text-3xl font-black tabular-nums md:text-4xl">{data ? `$${usd(data.balance)}` : "--"}</span>
              {perf && (
                <span className="font-mono text-[11px]">
                  <span className={perf.pnl >= 0 ? "text-gk-green" : "text-gk-red"}>{`${signedUsd(perf.pnl)} do robô`}</span>
                  <span className="text-gk-muted">{` · ${perf.trades} trades · ${perf.wins}W/${perf.losses}L`}</span>
                </span>
              )}
            </div>
          </header>

          <div className="grid gap-4 md:grid-cols-[180px_1fr_220px] md:items-center">
            <aside aria-label="Estatísticas" className="order-2 grid grid-cols-2 gap-x-4 md:order-1 md:grid-cols-1">
              <Stat label="Tokens varridos" value={String(stats.scanned ?? 0)} />
              <Stat label="Segurança média" value={String(Math.round((stats.safety ?? 0) * 100))} />
              <Stat label="Sinais" value={String(stats.signals ?? 0)} />
              <Stat label="Em posição" value={String(openPnlCount)} />
              <Stat label="Taxa de acerto" value={(perf?.winRate ?? 0).toFixed(2)} tone={(perf?.winRate ?? 0) >= 0.5 ? "green" : undefined} />
              <div className="col-span-2 mt-2 rounded-xl border-2 border-gk-blue/60 bg-gk-blue/5 p-3 md:col-span-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gk-blue">{running ? "Vigiando" : "Último foco"}</p>
                <p className="truncate font-mono text-sm font-bold">{pair(focus)}</p>
                <p className="truncate text-[11px] text-gk-muted">{stats.lastMessage ?? "Aguardando primeira varredura"}</p>
              </div>
            </aside>

            <div className="order-1 md:order-2">
              <GrokOrbit candidates={stats.candidates ?? []} focus={focus} running={running} />
            </div>

            <aside aria-label="Controle" className="order-3 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-gk-muted">Sinal atual</span>
                <span
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-black",
                    side === "buy" ? "bg-gk-blue text-gk-card" : side === "sell" ? "bg-gk-green text-gk-card" : "bg-gk-bg text-gk-muted",
                  )}
                >
                  {side === "buy" ? "BUY" : side === "sell" ? "SELL" : "WAIT"}
                </span>
              </div>
              <button
                type="button"
                onClick={toggle}
                disabled={busy || isLoading}
                className={cn(
                  "h-14 rounded-2xl text-lg font-black tracking-wide text-gk-card shadow-[0_6px_18px_rgba(15,23,42,0.18)] transition-transform active:scale-[0.98] disabled:opacity-60",
                  running ? "bg-gk-red" : "bg-gk-green",
                )}
              >
                {busy ? "..." : running ? "STOP" : "START"}
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex h-10 items-center justify-center gap-2 rounded-xl border border-gk-line text-sm font-semibold text-gk-ink hover:bg-gk-bg"
              >
                <Settings2 className="size-4" aria-hidden="true" />
                Configurar
              </button>

              <div className="flex flex-col gap-2 rounded-2xl border border-gk-line p-3">
                <div className="flex items-center gap-2">
                  {focusMarket && <AssetIcon market={focusMarket} size={28} />}
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-bold">{pair(focus)}</span>
                    <span className="font-mono text-[11px] text-gk-muted">
                      {focusCandidate && focusMarket ? formatPrice(focusCandidate.price, focusMarket.priceDecimals) : "--"}
                    </span>
                  </div>
                  {focusCandidate && (
                    <span className={cn("ml-auto font-mono text-xs font-semibold", focusCandidate.change >= 0 ? "text-gk-green" : "text-gk-red")}>
                      {`${focusCandidate.change >= 0 ? "+" : ""}${focusCandidate.change.toFixed(2)}%`}
                    </span>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-y-1 font-mono text-[11px]">
                  <dt className="text-gk-muted">Margem</dt>
                  <dd className="text-right">{data ? `$${usd(data.settings.marginUsd)}` : "--"}</dd>
                  <dt className="text-gk-muted">Alavancagem</dt>
                  <dd className="text-right">{data ? `${data.settings.leverage}x` : "--"}</dd>
                  <dt className="text-gk-muted">TP / SL</dt>
                  <dd className="text-right">{data ? `${data.settings.takeProfitPercent}% / ${data.settings.stopLossPercent}%` : "--"}</dd>
                  <dt className="text-gk-muted">Segurança</dt>
                  <dd className="text-right">{focusCandidate ? `${Math.round(focusCandidate.safety * 100)}%` : "--"}</dd>
                </dl>
              </div>
            </aside>
          </div>
        </section>

        <div className="grid gap-3 md:grid-cols-[1.6fr_1fr] md:gap-4">
          <section aria-label="Gráfico" className="overflow-hidden rounded-3xl bg-gk-card shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
            <div className="h-[340px] md:h-[400px]">
              <GrokChart symbol={focus} events={data?.events ?? []} />
            </div>
          </section>
          <section aria-label="Log do robô" className="overflow-hidden rounded-3xl bg-gk-card shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
            <GrokLog events={data?.events ?? []} />
          </section>
        </div>

        {data && data.positions.length > 0 && (
          <section aria-labelledby="gk-pos" className="overflow-hidden rounded-3xl bg-gk-card shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
            <div className="flex items-center justify-between border-b border-gk-line px-4 py-3">
              <h2 id="gk-pos" className="text-sm font-bold">{`Posições abertas na conta ${data.settings.account === "real" ? "real" : "demo"}`}</h2>
              <Link href="/futures" className="text-xs font-semibold text-gk-blue hover:underline">
                Gerenciar na negociação
              </Link>
            </div>
            <ul className="divide-y divide-gk-line">
              {data.positions.map((p) => {
                const m = getMarket(p.symbol)
                const d = m?.priceDecimals ?? 2
                return (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                    {m && <AssetIcon market={m} size={24} />}
                    <span className="font-bold">{pair(p.symbol)}</span>
                    <span className={cn("font-semibold", p.side === "long" ? "text-gk-blue" : "text-gk-green")}>{`${p.side === "long" ? "Long" : "Short"} ${p.leverage}x`}</span>
                    <span className="hidden font-mono text-gk-muted sm:inline">{`entrada ${formatPrice(p.entry_price, d)}`}</span>
                    <span className="ml-auto font-mono text-gk-muted">
                      {`TP ${p.take_profit != null ? formatPrice(p.take_profit, d) : "--"} · SL ${p.stop_loss != null ? formatPrice(p.stop_loss, d) : "--"}`}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>

      {data && settingsOpen && (
        <GrokSettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          initial={data.settings}
          running={running}
          balances={data.balances}
          onSubmit={submit}
        />
      )}

      <GrokMinDepositDialog
        open={minDepositOpen}
        onOpenChange={setMinDepositOpen}
        realBalance={realBalance}
        minUsd={gate.minUsd}
        onContinue={canStartGrok ? () => setSettingsOpen(true) : undefined}
      />
    </div>
  )
}
