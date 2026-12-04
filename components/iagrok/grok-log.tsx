"use client"

import { getMarket, formatPrice } from "@/lib/futures/markets"
import { cn } from "@/lib/utils"
import type { GrokEvent } from "./types"
import { pair, signedUsd } from "./types"

const time = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })

export function GrokLog({ events }: { events: GrokEvent[] }) {
  return (
    <div className="flex h-full min-h-[260px] flex-col">
      <div className="flex items-center gap-2 border-b border-gk-line px-4 py-3 font-mono text-xs">
        <span className="text-gk-green">$</span>
        <span className="font-semibold text-gk-ink">tail -f grok.log</span>
        <span className="ml-auto size-2 animate-pulse rounded-full bg-gk-green" aria-hidden="true" />
      </div>
      {events.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-gk-muted">As entradas e saídas do robô aparecem aqui.</p>
      ) : (
        <ol className="flex max-h-[340px] flex-1 flex-col overflow-y-auto font-mono text-[11px]" aria-live="polite">
          {events.map((e) => {
            const market = e.symbol ? getMarket(e.symbol) : undefined
            const buy = e.side === "buy"
            return (
              <li key={e.id} className="flex items-center gap-2 border-b border-gk-line/60 px-4 py-1.5">
                <span className="shrink-0 text-gk-muted">{time(e.created_at)}</span>
                {e.kind === "open" || e.kind === "close" ? (
                  <>
                    <span
                      className={cn(
                        "shrink-0 rounded px-1.5 py-px text-[10px] font-bold text-gk-card",
                        e.kind === "close" ? "bg-gk-ink" : buy ? "bg-gk-blue" : "bg-gk-green",
                      )}
                    >
                      {e.kind === "close" ? "EXIT" : buy ? "BUY" : "SELL"}
                    </span>
                    <span className="truncate font-semibold text-gk-ink">{e.symbol ? pair(e.symbol) : ""}</span>
                    {e.kind === "open" && e.price != null && market && (
                      <span className="hidden truncate text-gk-muted sm:inline">{`@ ${formatPrice(e.price, market.priceDecimals)}`}</span>
                    )}
                    {e.kind === "close" && e.message && <span className="hidden truncate text-gk-muted sm:inline">{e.message}</span>}
                    <span className={cn("ml-auto shrink-0 font-semibold", e.pnl == null ? "text-gk-muted" : e.pnl >= 0 ? "text-gk-green" : "text-gk-red")}>
                      {e.pnl != null ? signedUsd(e.pnl) : e.is_demo ? "demo" : "real"}
                    </span>
                  </>
                ) : (
                  <span className={cn("truncate", e.kind === "error" ? "text-gk-red" : "text-gk-muted")}>
                    {`${e.symbol ? `${pair(e.symbol)} · ` : ""}${e.message ?? ""}`}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
