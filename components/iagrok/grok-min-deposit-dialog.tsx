"use client"

import Link from "next/link"
import { Wallet } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { GROK_MIN_BALANCE_USD } from "@/lib/iagrok/constants"
import { usd } from "./types"

export function GrokMinDepositDialog({
  open,
  onOpenChange,
  realBalance,
  onContinue,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  realBalance: number
  onContinue?: () => void
}) {
  const canOperate = realBalance >= GROK_MIN_BALANCE_USD
  const missing = Math.max(0, GROK_MIN_BALANCE_USD - realBalance)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-gk-line bg-gk-card text-gk-ink sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-gk-ink">IA Grok</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-gk-muted">
            A IA Grok só funciona para quem depositou no mínimo US$ {usd(GROK_MIN_BALANCE_USD, 0)} na conta para
            operar.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3 rounded-xl border border-gk-line bg-gk-bg/60 p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gk-ink text-gk-card">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-gk-muted">Saldo real</span>
              <span className="font-mono text-lg font-bold tabular-nums">{`$${usd(realBalance)}`}</span>
              {!canOperate && (
                <span className="text-xs text-gk-red">{`Faltam US$ ${usd(missing)} para o mínimo de US$ ${usd(GROK_MIN_BALANCE_USD, 0)}.`}</span>
              )}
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
            {canOperate && onContinue ? (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onContinue()
                }}
                className="h-11 flex-1 rounded-xl bg-gk-green text-sm font-bold text-gk-card"
              >
                Continuar
              </button>
            ) : (
              <Link
                href="/deposit"
                className="flex h-11 flex-1 items-center justify-center rounded-xl bg-gk-ink text-sm font-bold text-gk-card"
              >
                Depositar agora
              </Link>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
