"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWRInfinite from "swr/infinite"
import { ChevronLeft, BarChart3 } from "lucide-react"
import { AssetIcon } from "@/components/futures/asset-icon"
import { getMarket, formatPrice } from "@/lib/futures/markets"
import type { Position } from "@/lib/futures/types"
import type { TermTheme } from "@/lib/futures/term-theme"
import { cn } from "@/lib/utils"

type Account = "real" | "demo"
type Page = {
  open: Position[]
  closed: Position[]
  hasMore: boolean
  summary: { count: number; wins: number; pnl: number } | null
}

const REASON: Record<string, string> = {
  close: "Fechada por você",
  manual: "Fechada por você",
  take_profit: "Take Profit",
  stop_loss: "Stop Loss",
  trailing_stop: "Trailing stop",
  liquidation: "Liquidação",
  reduce: "Ordem de redução",
  admin_close: "Fechada pelo suporte",
}

const usd = (v: number) => {
  // Resultados de centavos (posições pequenas) não podem virar "0,00".
  const digits = v !== 0 && Math.abs(v) < 0.01 ? 4 : 2
  return v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "-" : ""}US$ ${usd(Math.abs(v))}`
const pct = (v: number) => `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(v).toFixed(Math.abs(v) < 0.1 && v !== 0 ? 3 : 2)}%`
const qtyText = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 8 })
const time = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })

function duration(from: string, to: string) {
  const min = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60000))
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h}h ${min % 60}min`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

class AuthError extends Error {}
const fetcher = async (url: string): Promise<Page> => {
  const res = await fetch(url, { cache: "no-store" })
  if (res.status === 401) throw new AuthError()
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Erro ao carregar")
  return res.json()
}

function PositionRow({ p, closed }: { p: Position; closed: boolean }) {
  const market = getMarket(p.symbol)
  const d = market?.priceDecimals ?? 2
  const long = p.side === "long"
  const roi = p.margin > 0 ? (p.realized_pnl / p.margin) * 100 : 0
  const unit = market?.qtyUnit ?? ""

  return (
    <li className="flex flex-col gap-3 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {market ? (
            <AssetIcon market={market} size={32} />
          ) : (
            <span className="size-8 shrink-0 rounded-full bg-term-line" aria-hidden="true" />
          )}
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="truncate text-sm font-semibold">{p.symbol}</p>
            <p className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className={cn("font-semibold", long ? "text-long" : "text-short")}>{`${long ? "Long" : "Short"} ${p.leverage}x`}</span>
              <span className="text-term-muted">{`${p.margin_mode === "cross" ? "Cruzada" : "Isolada"} · ${qtyText(p.qty)} ${unit}`}</span>
            </p>
          </div>
        </div>
        {closed ? (
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <p className={cn("font-mono text-sm font-semibold tabular-nums", p.realized_pnl >= 0 ? "text-long" : "text-short")}>
              {signed(p.realized_pnl)}
            </p>
            <p className={cn("font-mono text-xs tabular-nums", roi >= 0 ? "text-long" : "text-short")}>
              {pct(roi)}
            </p>
          </div>
        ) : (
          <span className="shrink-0 rounded bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">Aberta</span>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-4">
        <div className="flex flex-col">
          <dt className="text-term-muted">Entrada</dt>
          <dd className="font-mono tabular-nums">{formatPrice(p.entry_price, d)}</dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-term-muted">{closed ? "Saída" : "Margem"}</dt>
          <dd className="font-mono tabular-nums">{closed ? formatPrice(p.exit_price, d) : `US$ ${usd(p.margin)}`}</dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-term-muted">{closed ? "Motivo" : "Aberta às"}</dt>
          <dd className={cn(closed && p.close_reason === "liquidation" && "text-short")}>
            {closed ? (REASON[p.close_reason ?? ""] ?? "Encerrada") : `${time(p.opened_at)} · ${day(p.opened_at)}`}
          </dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-term-muted">{closed ? "Horário" : "Taxas"}</dt>
          <dd className="font-mono tabular-nums">
            {closed && p.closed_at
              ? `${time(p.opened_at)} → ${time(p.closed_at)} · ${duration(p.opened_at, p.closed_at)}`
              : `US$ ${usd(p.fees_paid)}`}
          </dd>
        </div>
      </dl>
    </li>
  )
}

export function PositionsHistory({ initialTheme }: { initialTheme: TermTheme }) {
  const router = useRouter()
  const [account, setAccount] = useState<Account>("real")
  const themeClass = initialTheme === "light" ? "term-light" : "term-dark"

  const { data, error, size, setSize, isLoading, isValidating } = useSWRInfinite<Page>(
    (index, prev) => {
      if (prev && !prev.hasMore) return null
      const before = prev?.closed.at(-1)?.closed_at
      return `/api/futures/positions/history?account=${account}${index > 0 && before ? `&before=${encodeURIComponent(before)}` : ""}`
    },
    fetcher,
    { revalidateFirstPage: true, refreshInterval: 15000 },
  )

  const unauthenticated = error instanceof AuthError
  useEffect(() => {
    if (unauthenticated) router.replace("/auth/login?next=/transactions")
  }, [unauthenticated, router])

  const first = data?.[0]
  const open = first?.open ?? []
  const closed = useMemo(() => (data ?? []).flatMap((p) => p.closed), [data])
  const hasMore = data?.at(-1)?.hasMore ?? false
  const summary = first?.summary

  const byDay = useMemo(() => {
    const groups: { label: string; items: Position[] }[] = []
    for (const p of closed) {
      const label = day(p.closed_at ?? p.opened_at)
      const last = groups.at(-1)
      if (last?.label === label) last.items.push(p)
      else groups.push({ label, items: [p] })
    }
    return groups
  }, [closed])

  const seg = (on: boolean) =>
    cn(
      "h-11 flex-1 rounded-lg text-sm font-medium transition-colors",
      on ? "bg-primary text-primary-foreground" : "text-term-muted hover:bg-term-line/50 hover:text-term-text",
    )

  return (
    <div className={cn("min-h-dvh bg-term-bg font-sans text-term-text", themeClass)}>
      <header className="sticky top-0 z-10 border-b border-term-line bg-term-panel/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
          <Link
            href="/futures"
            aria-label="Voltar"
            className="-ml-2 flex size-9 items-center justify-center rounded-full text-term-muted transition-colors hover:bg-term-line hover:text-term-text"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </Link>
          <h1 className="text-base font-semibold">Transações</h1>
        </div>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
        <div role="radiogroup" aria-label="Conta" className="flex gap-1 rounded-xl border border-term-line bg-term-panel p-1">
          <button type="button" role="radio" aria-checked={account === "real"} className={seg(account === "real")} onClick={() => setAccount("real")}>
            Conta real
          </button>
          <button type="button" role="radio" aria-checked={account === "demo"} className={seg(account === "demo")} onClick={() => setAccount("demo")}>
            Conta demo
          </button>
        </div>

        {summary && summary.count > 0 && (
          <section aria-label="Resumo" className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-term-line bg-term-line">
            <div className="flex flex-col gap-1 bg-term-panel p-4">
              <span className="text-xs text-term-muted">Resultado total</span>
              <span className={cn("font-mono text-sm font-semibold tabular-nums md:text-base", summary.pnl >= 0 ? "text-long" : "text-short")}>
                {signed(summary.pnl)}
              </span>
            </div>
            <div className="flex flex-col gap-1 bg-term-panel p-4">
              <span className="text-xs text-term-muted">Operações</span>
              <span className="font-mono text-sm font-semibold tabular-nums md:text-base">{summary.count}</span>
            </div>
            <div className="flex flex-col gap-1 bg-term-panel p-4">
              <span className="text-xs text-term-muted">Com lucro</span>
              <span className="font-mono text-sm font-semibold tabular-nums md:text-base">
                {`${Math.round((summary.wins / summary.count) * 100)}%`}
              </span>
            </div>
          </section>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16" role="status" aria-label="Carregando">
            <div className="size-6 animate-spin rounded-full border-2 border-term-line border-t-primary" />
          </div>
        ) : error && !(error instanceof AuthError) ? (
          <p className="rounded-xl border border-term-line bg-term-panel px-4 py-10 text-center text-sm text-short">
            Não foi possível carregar suas posições.
          </p>
        ) : open.length === 0 && closed.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-term-line bg-term-panel px-4 py-14 text-center">
            <span className="flex size-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BarChart3 className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium">Nenhuma posição nesta conta ainda</p>
            <Link href="/futures" className="text-sm font-medium text-primary hover:underline">
              Começar a negociar
            </Link>
          </div>
        ) : (
          <>
            {open.length > 0 && (
              <section aria-labelledby="open-title" className="overflow-hidden rounded-xl border border-term-line bg-term-panel">
                <h2 id="open-title" className="border-b border-term-line px-4 py-3.5 text-sm font-semibold">
                  {`Posições abertas (${open.length})`}
                </h2>
                <ul className="flex flex-col divide-y divide-term-line">
                  {open.map((p) => (
                    <PositionRow key={p.id} p={p} closed={false} />
                  ))}
                </ul>
              </section>
            )}

            {byDay.map((g) => (
              <section key={g.label} aria-label={`Encerradas em ${g.label}`} className="overflow-hidden rounded-xl border border-term-line bg-term-panel">
                <h2 className="flex items-center justify-between border-b border-term-line px-4 py-3.5 text-sm font-semibold">
                  <span>{g.label}</span>
                  <span className="text-xs font-normal text-term-muted">{`${g.items.length} ${g.items.length === 1 ? "posição" : "posições"}`}</span>
                </h2>
                <ul className="flex flex-col divide-y divide-term-line">
                  {g.items.map((p) => (
                    <PositionRow key={p.id} p={p} closed />
                  ))}
                </ul>
              </section>
            ))}

            {hasMore && (
              <button
                type="button"
                onClick={() => setSize(size + 1)}
                disabled={isValidating}
                className="h-11 rounded-xl border border-term-line text-sm font-medium text-term-muted transition-colors hover:bg-term-panel hover:text-term-text disabled:opacity-50"
              >
                {isValidating ? "Carregando…" : "Carregar mais"}
              </button>
            )}
          </>
        )}
      </main>
    </div>
  )
}
