"use client"

import Image from "next/image"
import { memo, useEffect, useState } from "react"
import {
  Bot,
  Eye,
  Fish,
  Lock,
  MessageSquareCode,
  Radar,
  Rocket,
  ShieldAlert,
  Timer,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react"
import { getMarket } from "@/lib/futures/markets"
import { AssetIcon } from "@/components/futures/asset-icon"
import { cn } from "@/lib/utils"
import type { GrokCandidate } from "./types"

const FALLBACK = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "DOGEUSDT", "BNBUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT"]

/** Agentes do robô (anel interno): cada um "acende" quando é a vez dele analisar. */
const AGENTS: { icon: LucideIcon; label: string; glow: string; tint: string }[] = [
  { icon: Rocket, label: "Momentum", glow: "#f97316", tint: "text-[#ef4444]" },
  { icon: Timer, label: "Timing", glow: "#f59e0b", tint: "text-[#f59e0b]" },
  { icon: ShieldAlert, label: "Risco", glow: "#ef4444", tint: "text-[#ef4444]" },
  { icon: Eye, label: "Vigia", glow: "#ef4444", tint: "text-[#ef4444]" },
  { icon: Lock, label: "Segurança", glow: "#14b8a6", tint: "text-[#14b8a6]" },
  { icon: Wallet, label: "Liquidez", glow: "#2563eb", tint: "text-[#2563eb]" },
  { icon: Users, label: "Fluxo", glow: "#2563eb", tint: "text-[#2563eb]" },
  { icon: Fish, label: "Baleias", glow: "#0ea5e9", tint: "text-[#0f172a]" },
  { icon: MessageSquareCode, label: "Sentimento", glow: "#8b5cf6", tint: "text-[#8b5cf6]" },
  { icon: Zap, label: "Volatilidade", glow: "#f59e0b", tint: "text-[#0f172a]" },
  { icon: Bot, label: "Execução", glow: "#8b5cf6", tint: "text-[#6366f1]" },
  { icon: Radar, label: "Scanner", glow: "#22c55e", tint: "text-[#16a34a]" },
]

const polar = (radius: number, i: number, n: number) => {
  const a = (i / n) * Math.PI * 2
  return { x: 50 + radius * Math.sin(a), y: 50 - radius * Math.cos(a) }
}

function TokenBubble({ symbol, side, target }: { symbol: string; side: "buy" | "sell" | null; target: boolean }) {
  const market = getMarket(symbol)
  if (!market) return null
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="relative flex items-center justify-center">
        {target && (
          <span
            className="absolute -inset-2 animate-[spin_6s_linear_infinite] rounded-full border-2 border-dashed border-gk-red"
            aria-hidden="true"
          />
        )}
        <span
          className={cn(
            "flex items-center justify-center rounded-full bg-gk-card p-0.5 shadow-[0_2px_6px_rgba(15,23,42,0.18)] ring-2",
            side === "buy" ? "ring-gk-blue/70" : side === "sell" ? "ring-gk-green/70" : "ring-gk-card",
          )}
        >
          <AssetIcon market={market} size={22} />
        </span>
      </span>
      <span className="text-[8px] font-black uppercase tracking-wide text-gk-ink">{market.base.slice(0, 7)}</span>
    </div>
  )
}

/**
 * Radar no estilo da mesa do Grok: núcleo com teia e brilho, anel de agentes que acendem em sequência
 * com um "laser" saindo do robô, faixa grossa com marcações e arcos correndo, e os tokens por fora,
 * com o alvo marcado por um círculo tracejado. Os anéis giram por uma variável CSS (--gk-a) que os
 * ícones leem ao contrário para continuarem em pé.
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
  const [active, setActive] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setActive((i) => (i + 1) % AGENTS.length), running ? 900 : 1800)
    return () => clearInterval(id)
  }, [running])

  const tokens = (candidates.length ? candidates : FALLBACK.map((s) => ({ symbol: s, side: null }) as Pick<GrokCandidate, "symbol" | "side">)).slice(0, 10)
  const targetIndex = Math.max(0, tokens.findIndex((t) => t.symbol === focus))
  const speed = running ? 1 : 2.2
  const agent = AGENTS[active]
  const agentPos = polar(24, active, AGENTS.length)
  const targetPos = polar(45, targetIndex, tokens.length)

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[520px] select-none">
      {/* Raios finos de fundo (estrela) */}
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden="true">
        {Array.from({ length: 36 }, (_, i) => {
          const a = (i / 36) * Math.PI * 2
          const r1 = i % 3 === 0 ? 46 : 48
          return (
            <line
              key={i}
              x1={50 + r1 * Math.sin(a)}
              y1={50 - r1 * Math.cos(a)}
              x2={50 + 50 * Math.sin(a)}
              y2={50 - 50 * Math.cos(a)}
              stroke="#cbd2dc"
              strokeWidth="0.25"
            />
          )
        })}
      </svg>

      {/* Faixa grossa com marcações coloridas e arcos que correm */}
      <div className="gk-orbit absolute inset-0" style={{ animationDuration: `${50 * speed}s` }} aria-hidden="true">
        <svg viewBox="0 0 100 100" className="size-full">
          <circle cx="50" cy="50" r="36" fill="none" stroke="#e9ecf1" strokeWidth="4.2" />
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i / 24) * Math.PI * 2
            const color = i % 7 === 0 ? "#ef4444" : i % 5 === 0 ? "#14b8a6" : i % 2 === 0 ? "#1f9d55" : "#94a3b8"
            return (
              <line
                key={i}
                x1={50 + 34.4 * Math.sin(a)}
                y1={50 - 34.4 * Math.cos(a)}
                x2={50 + 37.6 * Math.sin(a)}
                y2={50 - 37.6 * Math.cos(a)}
                stroke={color}
                strokeWidth={i % 2 === 0 ? 0.7 : 0.4}
                strokeLinecap="round"
              />
            )
          })}
        </svg>
      </div>
      <div className="gk-orbit absolute inset-0" style={{ animationDuration: `${9 * speed}s` }} aria-hidden="true">
        <svg viewBox="0 0 100 100" className="size-full">
          <circle cx="50" cy="50" r="36" fill="none" stroke="#1f9d55" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="18 208" />
        </svg>
      </div>
      <div className="gk-orbit absolute inset-0" style={{ animationDuration: `${14 * speed}s`, animationDirection: "reverse" }} aria-hidden="true">
        <svg viewBox="0 0 100 100" className="size-full">
          <circle cx="50" cy="50" r="36" fill="none" stroke="#1f9d55" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="10 216" />
          <circle cx="50" cy="50" r="36" fill="none" stroke="#f97316" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="0 120 22 84" className={running ? "opacity-100" : "opacity-0"} />
        </svg>
      </div>

      {/* Núcleo: brilho + teia */}
      <div
        className="absolute left-1/2 top-1/2 size-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(37,99,235,0.16) 0%, rgba(37,99,235,0.06) 45%, transparent 70%)" }}
        aria-hidden="true"
      />
      <div className="gk-orbit absolute inset-0" style={{ animationDuration: `${80 * speed}s`, animationDirection: "reverse" }} aria-hidden="true">
        <svg viewBox="0 0 100 100" className="size-full">
          {[9, 13, 17].map((r) => (
            <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#93a4c3" strokeWidth="0.25" opacity="0.7" />
          ))}
          {Array.from({ length: 16 }, (_, i) => {
            const a = (i / 16) * Math.PI * 2
            return (
              <line
                key={i}
                x1={50 + 9 * Math.sin(a)}
                y1={50 - 9 * Math.cos(a)}
                x2={50 + 19 * Math.sin(a)}
                y2={50 - 19 * Math.cos(a)}
                stroke="#93a4c3"
                strokeWidth="0.2"
                opacity="0.7"
              />
            )
          })}
        </svg>
      </div>

      {/* Anel de agentes + laser até o agente ativo */}
      <div className="gk-orbit absolute inset-0" style={{ animationDuration: `${70 * speed}s` }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden="true">
          <line x1="50" y1="50" x2={agentPos.x} y2={agentPos.y} stroke={agent.glow} strokeWidth="0.7" strokeLinecap="round" opacity="0.85" />
        </svg>
        {AGENTS.map((a, i) => {
          const p = polar(24, i, AGENTS.length)
          const on = i === active
          const Icon = a.icon
          return (
            <div key={a.label} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              <div className="gk-upright">
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full transition-all duration-300 sm:size-9 md:size-10",
                    on ? "scale-125 bg-gk-card" : "bg-transparent",
                  )}
                  style={on ? { boxShadow: `0 0 0 4px ${a.glow}33, 0 0 18px ${a.glow}aa` } : undefined}
                  title={a.label}
                >
                  <span className="flex size-6 items-center justify-center rounded-full bg-gk-ink sm:size-7 md:size-8">
                    <Icon className={cn("size-3.5 sm:size-4", a.tint === "text-[#0f172a]" ? "text-gk-card" : a.tint)} strokeWidth={2.4} aria-hidden="true" />
                  </span>
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Tokens por fora + linha tracejada até o alvo */}
      <div className="gk-orbit absolute inset-0" style={{ animationDuration: `${120 * speed}s`, animationDirection: "reverse" }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden="true">
          <line x1="50" y1="50" x2={targetPos.x} y2={targetPos.y} stroke="#ef4444" strokeWidth="0.45" strokeDasharray="1.2 1.2" opacity="0.8" />
        </svg>
        {tokens.map((t, i) => {
          const p = polar(45, i, tokens.length)
          return (
            <div key={t.symbol} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              <div className="gk-upright">
                <TokenBubble symbol={t.symbol} side={t.side} target={i === targetIndex} />
              </div>
            </div>
          )
        })}
      </div>

      {/* Mascote no centro */}
      <div className="absolute left-1/2 top-1/2 size-[19%] -translate-x-1/2 -translate-y-1/2">
        <div className={cn("relative size-full overflow-hidden rounded-full shadow-[0_10px_28px_rgba(15,23,42,0.28)] ring-4 ring-gk-card", running && "gk-breathe")}>
          <Image src="/images/grok-mascot.webp" alt="Grok Bot" fill sizes="120px" className="scale-[1.42] object-cover" priority />
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{`Agente ativo: ${agent.label}`}</p>
    </div>
  )
})
