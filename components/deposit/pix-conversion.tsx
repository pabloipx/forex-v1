"use client"

import useSWR from "swr"
import { RefreshCw } from "lucide-react"

export interface FxQuote {
  market_rate: number
  rate: number
  spread_percent: number
  min_deposit_usd: number
  max_deposit_usd: number
  source: string
  updated_at: string
}

const fetcher = async (url: string): Promise<FxQuote> => {
  const res = await fetch(url, { cache: "no-store" })
  const data = await res.json()
  if (!res.ok) throw new Error(data?.error || "Cotacao indisponivel")
  return data
}

export function useUsdBrlQuote() {
  return useSWR<FxQuote>("/api/fx/usd-brl", fetcher, {
    refreshInterval: 30_000,
    revalidateOnFocus: true,
    dedupingInterval: 10_000,
  })
}

export const fmtUsd = (v: number) =>
  v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const fmtBrl = (v: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function usdToBrlClient(usd: number, rate: number) {
  return Math.ceil(usd * rate * 100 - 1e-9) / 100
}

function timeAgo(iso?: string) {
  if (!iso) return ""
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return "agora"
  const m = Math.round(s / 60)
  return m < 60 ? `há ${m} min` : `há ${Math.round(m / 60)} h`
}

interface PixAmountProps {
  amount: string
  onAmountChange: (formatted: string) => void
  parsedUsd: number
  minUsd: number
  maxUsd: number
  quote?: FxQuote
  quoteError?: Error
  quoteLoading: boolean
  onRetryQuote: () => void
}

const QUICK_USD = [100, 250, 500, 1000, 2500, 5000]

function formatTyping(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 9)
  if (!digits) return ""
  return (Number.parseInt(digits, 10) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function PixAmount({
  amount,
  onAmountChange,
  parsedUsd,
  minUsd,
  maxUsd,
  quote,
  quoteError,
  quoteLoading,
  onRetryQuote,
}: PixAmountProps) {
  const brl = quote && parsedUsd > 0 ? usdToBrlClient(parsedUsd, quote.rate) : 0
  const belowMin = parsedUsd > 0 && parsedUsd < minUsd
  const aboveMax = parsedUsd > maxUsd

  const updated = quote ? timeAgo(quote.updated_at) : ""

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-white/10 bg-[#0B0F14] px-4 py-4">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="deposit-usd" className="text-sm text-white/55">
            Valor do depósito
          </label>
          <p id="deposit-usd-hint" className={`text-xs ${belowMin || aboveMax ? "text-red-400" : "text-white/40"}`}>
            {aboveMax ? `Máx. US$ ${fmtUsd(maxUsd)}` : `Mín. US$ ${fmtUsd(minUsd)}`}
          </p>
        </div>
        <div className="mt-3 flex items-end gap-2">
          <span className="pb-1 text-lg font-medium leading-none text-white/35">US$</span>
          <input
            id="deposit-usd"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            onChange={(e) => onAmountChange(formatTyping(e.target.value))}
            placeholder={fmtUsd(minUsd)}
            aria-describedby="deposit-usd-hint"
            className="w-full min-w-0 bg-transparent font-mono text-4xl font-semibold leading-none tabular-nums text-white outline-none placeholder:text-white/15"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {QUICK_USD.filter((v) => v <= maxUsd).map((value) => {
          const active = Math.abs(parsedUsd - value) < 0.001
          return (
            <button
              key={value}
              type="button"
              disabled={value < minUsd}
              onClick={() => onAmountChange(fmtUsd(value))}
              aria-pressed={active}
              className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                active
                  ? "border-[#2190ff] bg-[#2190ff]/12"
                  : "border-white/8 bg-[#0B0F14] hover:border-white/20"
              }`}
            >
              <span className="text-sm font-semibold tabular-nums text-white">{`US$ ${value.toLocaleString("en-US")}`}</span>
              <span className="font-mono text-[11px] tabular-nums text-white/40">
                {quote ? `R$ ${fmtBrl(usdToBrlClient(value, quote.rate))}` : "—"}
              </span>
            </button>
          )
        })}
      </div>

      <div className="rounded-2xl bg-[#0B0F14] px-4 py-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-white/55">Você paga via PIX</span>
          <span
            aria-live="polite"
            className={`font-mono text-xl font-semibold tabular-nums ${quoteLoading && !quote ? "text-white/25" : "text-white"}`}
          >
            {`R$ ${brl > 0 ? fmtBrl(brl) : "0,00"}`}
          </span>
        </div>
        {quoteError ? (
          <button
            type="button"
            onClick={onRetryQuote}
            className="mt-2 flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Cotação indisponível. Tentar de novo
          </button>
        ) : (
          <p className="mt-1.5 text-xs text-white/40">
            {quote
              ? `1 USD = R$ ${quote.rate.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} · ${updated === "agora" ? "ao vivo" : `atualizado ${updated}`}`
              : "Buscando cotação..."}
          </p>
        )}
      </div>
    </div>
  )
}
