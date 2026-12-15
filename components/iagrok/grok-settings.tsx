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
  const [account, setAccount] = useState(initial.account)
  const [confirmReal, setConfirmReal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const parsed = Object.fromEntries(FIELDS.map((f) => [f.key, Number(String(form[f.key]).replace(",", "."))])) as Record<string, number>
  const invalid = FIELDS.find((f) => !Number.isFinite(parsed[f.key]) || parsed[f.key] < f.min || parsed[f.key] > f.max)
  const settings = { account, ...parsed } as GrokSettings

  const submit = async (start: boolean) => {
    if (invalid) {
      setError(`${invalid.label}: entre ${invalid.min} e ${invalid.max}`)
      return
    }
    if (start && account === "real" && !confirmReal) {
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

  const seg = (on: boolean) =>
    cn("flex h-11 flex-1 flex-col items-center justify-center rounded-lg text-sm font-semibold transition-colors", on ? "bg-gk-ink text-gk-card" : "text-gk-muted hover:text-gk-ink")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto border-gk-line bg-gk-card text-gk-ink sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-gk-ink">Configurar Grok Bot</DialogTitle>
          <DialogDescription className="text-gk-muted">
            O robô varre os ativos mais negociados e marca cada entrada como operação automática. Na conta real, o aluno não fecha essa operação: ela sai sozinha no STOP GAIN ou no STOP LOSS.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div role="radiogroup" aria-label="Conta" className="flex gap-1 rounded-xl bg-gk-bg p-1">
            <button type="button" role="radio" aria-checked={account === "demo"} className={seg(account === "demo")} onClick={() => setAccount("demo")}>
              Conta demo
              <span className="text-[11px] font-normal opacity-70">{`$${usd(balances.demo ?? 0)}`}</span>
            </button>
            <button type="button" role="radio" aria-checked={account === "real"} className={seg(account === "real")} onClick={() => setAccount("real")}>
              Conta real
              <span className="text-[11px] font-normal opacity-70">{`$${usd(balances.real ?? 0)}`}</span>
            </button>
          </div>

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

          {account === "real" && (
            <label className="flex items-start gap-2 rounded-lg border border-gk-red/30 bg-gk-red/5 p-3 text-xs leading-relaxed text-gk-ink">
              <input type="checkbox" checked={confirmReal} onChange={(e) => setConfirmReal(e.target.checked)} className="mt-0.5 size-4 accent-[#dc2626]" />
              <span>Entendo que o robô vai abrir posições com o meu saldo real e que operações alavancadas podem gerar perdas.</span>
            </label>
          )}

          <p className="text-[11px] leading-relaxed text-gk-muted">
            As posições abertas pelo robô aparecem nas suas posições normais, marcadas como Robô, e podem ser fechadas a qualquer momento.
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
