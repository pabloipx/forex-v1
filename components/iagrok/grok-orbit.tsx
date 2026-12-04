"use client"

import Image from "next/image"
import { memo } from "react"
import { getMarket } from "@/lib/futures/markets"
import { AssetIcon } from "@/components/futures/asset-icon"
import { cn } from "@/lib/utils"
import type { GrokCandidate } from "./types"

const FALLBACK = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "DOGEUSDT", "BNBUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT", "SUIUSDT", "PEPEUSDT"]

function Token({ symbol, side, focus, size }: { symbol: string; side: "buy" | "sell" | null; focus: boolean; size: number }) {
  const market = getMarket(symbol)
  if (!market) return null
  return (
    <div className="flex flex-col items-center gap-1">
      <span
        className={cn(
          "relative flex items-center justify-center rounded-full bg-gk-card shadow-[0_2px_8px_rgba(15,23,42,0.12)] ring-2",
          focus ? "ring-gk-green" : side === "buy" ? "ring-gk-blue/60" : side === "sell" ? "ring-gk-green/60" : "ring-gk-line",
        )}
        style={{ width: size + 8, height: size + 8 }}
      >
        <AssetIcon market={market} size={size} />
        {side && (
          <span
            className={cn("absolute -right-0.5 -top-0.5 size-2.5 rounded-full ring-2 ring-gk-card", side === "buy" ? "bg-gk-blue" : "bg-gk-green")}
            aria-hidden="true"
          />
        )}
      </span>
      <span className="rounded bg-gk-card/90 px-1 text-[9px] font-bold uppercase tracking-wide text-gk-ink">{market.base}</span>
    </div>
  )
}

/**
 * Radar do robô: dois anéis de tokens girando em sentidos opostos em volta do robô.
 * Cada token gira ao contrário do próprio anel para continuar em pé.
 */
export const GrokOrbit = memo(function GrokOrbit({
  candidates,
  focus,
  running,
}: {
  candidates: GrokCandidate[]
  focus?: string
  running: boolean
}) {
  const list = candidates.length ? candidates : FALLBACK.map((s) => ({ symbol: s, side: null }) as Pick<GrokCandidate, "symbol" | "side">)
  const outer = list.slice(0, 9)
  const inner = list.slice(9, 15)
  const speed = running ? 1 : 2.5

  const ring = (items: typeof list, radius: number, seconds: number, reverse: boolean, size: number) => {
    const dur = seconds * speed
    return (
    <div
      className="gk-orbit absolute inset-0"
      style={{ animationDuration: `${dur}s`, animationDirection: reverse ? "reverse" : "normal" }}
      aria-hidden="true"
    >
      {items.map((c, i) => {
        const angle = (i / items.length) * Math.PI * 2
        return (
          <div
            key={c.symbol}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${50 + radius * Math.sin(angle)}%`, top: `${50 - radius * Math.cos(angle)}%` }}
          >
            <div className="gk-upright">
              <Token symbol={c.symbol} side={c.side} focus={c.symbol === focus} size={size} />
            </div>
          </div>
        )
      })}
    </div>
    )
  }

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[520px]">
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden="true">
        <circle cx="50" cy="50" r="47" fill="none" className="stroke-gk-line" strokeWidth="0.4" strokeDasharray="0.6 1.6" />
        <circle cx="50" cy="50" r="33" fill="none" className="stroke-gk-line" strokeWidth="0.6" />
        <circle cx="50" cy="50" r="20" fill="none" className="stroke-gk-line" strokeWidth="0.4" />
        <g className="gk-spin origin-center" style={{ animationDuration: `${24 * speed}s`, transformBox: "view-box" }}>
          <circle cx="50" cy="50" r="40" fill="none" className="stroke-gk-green" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="14 46 6 60" />
        </g>
        <g className="gk-spin origin-center" style={{ animationDuration: `${36 * speed}s`, animationDirection: "reverse", transformBox: "view-box" }}>
          <circle cx="50" cy="50" r="26" fill="none" className="stroke-gk-green/70" strokeWidth="1" strokeLinecap="round" strokeDasharray="8 30 4 40" />
        </g>
      </svg>

      {ring(outer, 40, 60, false, 26)}
      {ring(inner, 26, 42, true, 22)}

      <div className="absolute left-1/2 top-1/2 flex size-[26%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-gk-card shadow-[0_8px_30px_rgba(15,23,42,0.18)] ring-1 ring-gk-line">
        <div className={cn("relative size-[86%] overflow-hidden rounded-full", running && "gk-breathe")}>
          <Image src="/images/iagrok-bot.png" alt="Grok Bot" fill sizes="140px" className="scale-[1.18] object-cover" priority />
        </div>
        {running && <span className="absolute inset-0 animate-ping rounded-full ring-2 ring-gk-green/40" aria-hidden="true" />}
      </div>
    </div>
  )
})
