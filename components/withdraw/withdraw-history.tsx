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
  pending: { label: "Pendente", cls: "bg-[#2190ff]/10 text-[#2190ff]" },
  approved: { label: "Aprovado", cls: "bg-[#16a34a]/10 text-[#16a34a]" },
  paid: { label: "Pago", cls: "bg-[#16a34a]/10 text-[#16a34a]" },
  rejected: { label: "Recusado", cls: "bg-short/15 text-[#dc2626]" },
  cancelled: { label: "Cancelado", cls: "bg-[#f3f5f7] text-[#81858c]" },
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
      className={cn("flex flex-col rounded-md border border-[#e6e8eb] bg-white", className)}
    >
      <header className="flex items-center justify-between gap-3 border-b border-[#e6e8eb] px-4 py-3">
        <h2 id="withdraw-history-title" className="text-sm font-semibold">
          Histórico de saques
        </h2>
        {list.length > 0 && <span className="text-xs text-[#81858c]">{`${list.length} ${list.length === 1 ? "saque" : "saques"}`}</span>}
      </header>

      {message && (
        <p
          role="status"
          className={cn(
            "mx-4 mt-3 rounded px-3 py-2 text-xs leading-relaxed",
            message.type === "ok" ? "bg-long/10 text-[#16a34a]" : "bg-[#dc2626]/10 text-[#dc2626]",
          )}
        >
          {message.text}
        </p>
      )}

      {isLoading ? (
        <p className="px-4 py-6 text-center text-xs text-[#81858c]">Carregando…</p>
      ) : error ? (
        <p className="px-4 py-6 text-center text-xs text-[#dc2626]">Não foi possível carregar seus saques.</p>
      ) : list.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-[#81858c]">Você ainda não solicitou nenhum saque.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-[#e6e8eb]">
          {list.map((w) => {
            const s = STATUS[w.status] ?? STATUS.pending
            const isConfirming = confirming === w.id
            return (
              <li key={w.id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="font-mono text-sm font-semibold">{`US$ ${usd(w.amount)}`}</p>
                    <p className="truncate text-xs text-[#81858c]">
                      {w.target ? `${w.label} · ${w.target}` : w.label}
                    </p>
                    <p className="text-xs text-[#81858c]">{when(w.createdAt)}</p>
                  </div>
                  <span className={cn("shrink-0 rounded px-2 py-0.5 text-xs font-medium", s.cls)}>{s.label}</span>
                </div>

                {w.status === "rejected" && w.reason && (
                  <p className="text-xs leading-relaxed text-[#81858c]">{`Motivo: ${w.reason}. O valor foi devolvido ao saldo.`}</p>
                )}

                {w.status === "pending" &&
                  (isConfirming ? (
                    <div className="flex flex-col gap-2 rounded border border-[#e6e8eb] bg-[#f3f5f7] p-3">
                      <p className="text-xs leading-relaxed">
                        {`Cancelar este saque? US$ ${usd(w.amount)} voltam na hora para o seu saldo.`}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => cancel(w)}
                          disabled={busy === w.id}
                          className="h-9 flex-1 rounded bg-short text-xs font-semibold text-[#121214] transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          {busy === w.id ? "Cancelando…" : "Sim, cancelar saque"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirming(null)}
                          disabled={busy === w.id}
                          className="h-9 flex-1 rounded border border-[#e6e8eb] text-xs font-medium text-[#81858c] hover:text-[#121214] disabled:opacity-50"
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
                      className="h-9 self-start rounded border border-[#e6e8eb] px-3 text-xs font-medium text-[#81858c] transition-colors hover:border-short hover:text-[#dc2626]"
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
