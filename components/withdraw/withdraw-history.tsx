"use client"

import { useState } from "react"
import useSWR from "swr"
import { cn } from "@/lib/utils"

type Withdrawal = {
  id: string
  amount: number
  method: string
  label: string
  target: string | null
  status: "pending" | "approved" | "paid" | "rejected" | "cancelled"
  reason: string | null
  createdAt: string
  reviewedAt: string | null
}

const STATUS: Record<Withdrawal["status"], { label: string; cls: string }> = {
  pending: { label: "Pendente", cls: "bg-primary/15 text-primary" },
  approved: { label: "Aprovado", cls: "bg-long/15 text-long" },
  paid: { label: "Pago", cls: "bg-long/15 text-long" },
  rejected: { label: "Recusado", cls: "bg-short/15 text-short" },
  cancelled: { label: "Cancelado", cls: "bg-term-bg text-term-muted" },
}

const fetcher = async (url: string) => {
  const res = await fetch(url, { cache: "no-store" })
  if (!res.ok) throw new Error("Erro ao carregar saques")
  return (await res.json()) as { withdrawals: Withdrawal[] }
}

const usd = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" })

export function WithdrawHistory({ className, onRefund }: { className?: string; onRefund?: (newBalance: number) => void }) {
  const { data, error, isLoading, mutate } = useSWR("/api/withdraw", fetcher, { revalidateOnFocus: true })
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null)

  const cancel = async (w: Withdrawal) => {
    setBusy(w.id)
    setMessage(null)
    try {
      const res = await fetch("/api/withdraw/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: w.id }),
      })
      const result = await res.json()
      if (!res.ok) {
        setMessage({ type: "error", text: result.error || "Não foi possível cancelar o saque." })
      } else {
        setMessage({ type: "ok", text: `Saque cancelado. US$ ${usd(w.amount)} voltaram para o seu saldo.` })
        onRefund?.(result.newBalance)
      }
    } catch {
      setMessage({ type: "error", text: "Erro de conexão ao cancelar. Tente novamente." })
    } finally {
      setBusy(null)
      setConfirming(null)
      mutate()
    }
  }

  const list = data?.withdrawals ?? []

  return (
    <section
      id="historico"
      aria-labelledby="withdraw-history-title"
      className={cn("flex flex-col rounded-md border border-term-line bg-term-panel", className)}
    >
      <header className="flex items-center justify-between gap-3 border-b border-term-line px-4 py-3">
        <h2 id="withdraw-history-title" className="text-sm font-semibold">
          Histórico de saques
        </h2>
        {list.length > 0 && <span className="text-xs text-term-muted">{`${list.length} ${list.length === 1 ? "saque" : "saques"}`}</span>}
      </header>

      {message && (
        <p
          role="status"
          className={cn(
            "mx-4 mt-3 rounded px-3 py-2 text-xs leading-relaxed",
            message.type === "ok" ? "bg-long/10 text-long" : "bg-short/10 text-short",
          )}
        >
          {message.text}
        </p>
      )}

      {isLoading ? (
        <p className="px-4 py-6 text-center text-xs text-term-muted">Carregando…</p>
      ) : error ? (
        <p className="px-4 py-6 text-center text-xs text-short">Não foi possível carregar seus saques.</p>
      ) : list.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-term-muted">Você ainda não solicitou nenhum saque.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-term-line">
          {list.map((w) => {
            const s = STATUS[w.status] ?? STATUS.pending
            const isConfirming = confirming === w.id
            return (
              <li key={w.id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="font-mono text-sm font-semibold">{`US$ ${usd(w.amount)}`}</p>
                    <p className="truncate text-xs text-term-muted">
                      {w.target ? `${w.label} · ${w.target}` : w.label}
                    </p>
                    <p className="text-xs text-term-muted">{when(w.createdAt)}</p>
                  </div>
                  <span className={cn("shrink-0 rounded px-2 py-0.5 text-xs font-medium", s.cls)}>{s.label}</span>
                </div>

                {w.status === "rejected" && w.reason && (
                  <p className="text-xs leading-relaxed text-term-muted">{`Motivo: ${w.reason}. O valor foi devolvido ao saldo.`}</p>
                )}

                {w.status === "pending" &&
                  (isConfirming ? (
                    <div className="flex flex-col gap-2 rounded border border-term-line bg-term-bg p-3">
                      <p className="text-xs leading-relaxed">
                        {`Cancelar este saque? US$ ${usd(w.amount)} voltam na hora para o seu saldo.`}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => cancel(w)}
                          disabled={busy === w.id}
                          className="h-9 flex-1 rounded bg-short text-xs font-semibold text-term-text transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          {busy === w.id ? "Cancelando…" : "Sim, cancelar saque"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirming(null)}
                          disabled={busy === w.id}
                          className="h-9 flex-1 rounded border border-term-line text-xs font-medium text-term-muted hover:text-term-text disabled:opacity-50"
                        >
                          Manter saque
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMessage(null)
                        setConfirming(w.id)
                      }}
                      className="h-9 self-start rounded border border-term-line px-3 text-xs font-medium text-term-muted transition-colors hover:border-short hover:text-short"
                    >
                      Cancelar saque
                    </button>
                  ))}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
