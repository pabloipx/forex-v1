"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { GrokSettings } from "./types"
import { usd } from "./types"

const FIELDS: { key: Exclude<keyof GrokSettings, "account">; label: string; hint: string; step: number; min: number; max: number; suffix?: string }[] = [
  { key: "marginUsd", label: "Margem por entrada", hint: "Valor em US$ de cada operação", step: 1, min: 5, max: 100000, suffix: "US$" },
  { key: "leverage", label: "Alavancagem", hint: "Isolada, de 1x a 50x", step: 1, min: 1, max: 50, suffix: "x" },
  { key: "takeProfitPercent", label: "STOP GAIN", hint: "Lucro alvo do resultado. Na conta real a operação fecha sozinha neste valor", step: 0.1, min: 0.2, max: 50, suffix: "%" },
  { key: "stopLossPercent", label: "STOP LOSS", hint: "Prejuízo máximo do resultado. Na conta real o aluno não pode fechar antes", step: 0.1, min: 0.2, max: 50, suffix: "%" },
  { key: "maxOpen", label: "Posições ao mesmo tempo", hint: "Máximo aberto pelo robô", step: 1, min: 1, max: 10 },
  { key: "maxTradesPerDay", label: "Entradas por dia", hint: "O robô para de entrar ao atingir", step: 1, min: 1, max: 200 },
  { key: "universe", label: "Ativos vigiados", hint: "Os mais negociados do dia", step: 1, min: 5, max: 60 },
]

export function GrokSettingsDialog({
  open,
  onOpenChange,
  initial,
  running,
  balances,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  initial: GrokSettings
  running: boolean
  balances: { demo?: number; real?: number }
  onSubmit: (settings: GrokSettings, start: boolean, confirmReal: boolean) => Promise<void>
}) {
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, String(v)])),
  )
  const [confirmReal, setConfirmReal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const parsed = Object.fromEntries(FIELDS.map((f) => [f.key, Number(String(form[f.key]).replace(",", "."))])) as Record<string, number>
  const invalid = FIELDS.find((f) => !Number.isFinite(parsed[f.key]) || parsed[f.key] < f.min || parsed[f.key] > f.max)
  const settings = { account: "real" as const, ...parsed } as GrokSettings

  const submit = async (start: boolean) => {
    if (invalid) {
      setError(`${invalid.label}: entre ${invalid.min} e ${invalid.max}`)
      return
    }
    if (start && !confirmReal) {
      setError("Confirme que o robô vai operar com o seu saldo real")
      return
    }
    setError("")
    setBusy(true)
    try {
      await onSubmit(settings, start, confirmReal)
      onOpenChange(false)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto border-gk-line bg-gk-card text-gk-ink sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-gk-ink">Configurar Grok Bot</DialogTitle>
          <DialogDescription className="text-gk-muted">
            O robô varre os ativos mais negociados e marca cada entrada como operação automática. Ele só usa a conta real: a operação sai sozinha no STOP GAIN ou no STOP LOSS, e o aluno não fecha antes.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
<<<<<<< HEAD
          <div className="flex items-center justify-between rounded-xl bg-gk-bg px-4 py-3">
            <span className="text-sm font-semibold">Conta real</span>
            <span className="font-mono text-sm tabular-nums text-gk-muted">{`$${usd(balances.real ?? 0)}`}</span>
          </div>
=======
          <p className="flex items-center justify-between rounded-xl bg-gk-bg px-3 py-2.5 text-sm">
            <span className="font-semibold">Conta real</span>
            <span className="font-mono tabular-nums text-gk-muted">{`$${usd(balances.real ?? 0)}`}</span>
          </p>
>>>>>>> fe2cce3 (Impede a iagrok de operar na conta demo.)

          <div className="grid grid-cols-2 gap-3">
            {FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-1">
                <span className="text-xs font-medium text-gk-ink">{f.label}</span>
                <span className="flex h-10 items-center rounded-lg border border-gk-line bg-gk-bg/60 px-3 focus-within:border-gk-ink">
                  <input
                    inputMode="decimal"
                    value={form[f.key]}
                    onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value.replace(/[^\d.,]/g, "") }))}
                    className="w-full bg-transparent font-mono text-sm text-gk-ink outline-none"
                  />
                  {f.suffix && <span className="text-xs text-gk-muted">{f.suffix}</span>}
                </span>
                <span className="text-[11px] leading-snug text-gk-muted">{f.hint}</span>
              </label>
            ))}
          </div>

<<<<<<< HEAD
          <label className="flex items-start gap-2 rounded-lg border border-gk-red/30 bg-gk-red/5 p-3 text-xs leading-relaxed text-gk-ink">
=======
          <label className="flex min-h-11 items-start gap-2 rounded-lg border border-gk-red/30 bg-gk-red/5 p-3 text-xs leading-relaxed text-gk-ink">
>>>>>>> fe2cce3 (Impede a iagrok de operar na conta demo.)
            <input type="checkbox" checked={confirmReal} onChange={(e) => setConfirmReal(e.target.checked)} className="mt-0.5 size-4 accent-[#dc2626]" />
            <span>Entendo que o robô vai abrir posições com o meu saldo real e que operações alavancadas podem gerar perdas.</span>
          </label>

          <p className="text-[11px] leading-relaxed text-gk-muted">
            As posições abertas pelo robô aparecem nas suas posições normais, marcadas como Robô. Na conta real elas saem sozinhas no STOP GAIN ou no STOP LOSS.
            Resultados passados não garantem resultados futuros.
          </p>

          {error && (
            <p role="alert" className="text-xs font-medium text-gk-red">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => submit(false)}
              className="h-11 flex-1 rounded-xl border border-gk-line text-sm font-semibold text-gk-ink hover:bg-gk-bg disabled:opacity-50"
            >
              Salvar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => submit(!running)}
              className={cn("h-11 flex-1 rounded-xl text-sm font-bold text-gk-card disabled:opacity-50", running ? "bg-gk-ink" : "bg-gk-green")}
            >
              {busy ? "Aguarde…" : running ? "Salvar e manter ligado" : "Salvar e ligar robô"}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
