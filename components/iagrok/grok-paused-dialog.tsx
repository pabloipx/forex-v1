"use client"

import Link from "next/link"
import { Wallet } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { GROK_MIN_BALANCE_USD, grokPausedMessage } from "@/lib/iagrok/constants"

export function GrokPausedDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const amount = GROK_MIN_BALANCE_USD.toLocaleString("pt-BR", { maximumFractionDigits: 0 })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-gk-line bg-gk-card text-gk-ink sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-gk-ink">IA Grok pausada</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-gk-muted">{grokPausedMessage()}</DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-3 rounded-xl border border-gk-line bg-gk-bg/60 p-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gk-ink text-gk-card">
            <Wallet className="size-5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-gk-muted">Depósito mínimo</span>
            <span className="font-mono text-lg font-bold tabular-nums">{`US$ ${amount}`}</span>
            <span className="text-xs leading-relaxed text-gk-muted">Saldo real na conta para operar.</span>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-11 flex-1 rounded-xl border border-gk-line text-sm font-semibold text-gk-ink hover:bg-gk-bg"
          >
            Fechar
          </button>
          <Link
            href="/deposit"
            className="flex h-11 flex-1 items-center justify-center rounded-xl bg-gk-ink text-sm font-semibold text-gk-card hover:opacity-90"
            onClick={() => onOpenChange(false)}
          >
            Depositar
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  )
}
