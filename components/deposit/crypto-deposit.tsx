"use client"

import { Check, CheckCircle2, Copy, Loader2 } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { useState } from "react"
import { CRYPTO_LIST, CRYPTO_MIN_USD, CRYPTO_OPTIONS, USD_TO_BRL, type CryptoType } from "@/lib/deposit/crypto"

interface CryptoDepositProps {
  cryptoType: CryptoType
  onCryptoTypeChange: (type: CryptoType) => void
  amountUsd: string
  onAmountUsdChange: (value: string) => void
  amountBrl: string
  txHash: string
  onTxHashChange: (value: string) => void
  showQR: boolean
  onShowQR: () => void
  onBack: () => void
  onSubmit: () => void
  loading: boolean
  success: boolean
  onFinish: () => void
  /** Mínimo configurado no admin; cai no padrão enquanto carrega. */
  minUsd?: number
}

export function CryptoDeposit({
  cryptoType,
  onCryptoTypeChange,
  amountUsd,
  onAmountUsdChange,
  amountBrl,
  txHash,
  onTxHashChange,
  showQR,
  onShowQR,
  onBack,
  onSubmit,
  loading,
  success,
  onFinish,
  minUsd = CRYPTO_MIN_USD,
}: CryptoDepositProps) {
  const [copied, setCopied] = useState(false)
  const crypto = CRYPTO_OPTIONS[cryptoType]

  const copyWallet = async () => {
    try {
      await navigator.clipboard.writeText(crypto.wallet)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (success) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-[#2190ff]/30 bg-[#121826] p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#2190ff]/20">
          <CheckCircle2 className="h-8 w-8 text-[#2190ff]" />
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-lg font-semibold text-white">Depósito enviado para análise</h3>
          <p className="text-sm leading-relaxed text-[#9CA3AF]">
            Recebemos seu depósito de ${amountUsd} USD em {crypto.symbol} (R$ {amountBrl}).
          </p>
          <p className="text-sm leading-relaxed text-[#9CA3AF]">
            Nossa equipe confere a transação na rede {crypto.network} e libera o saldo assim que confirmar.
          </p>
        </div>
        <button
          type="button"
          onClick={onFinish}
          className="w-full rounded-xl bg-[#2190ff] py-3 font-semibold text-white transition-colors hover:bg-[#0b5ed7]"
        >
          Voltar ao Dashboard
        </button>
      </div>
    )
  }

  if (!showQR) {
    return (
      <div className="flex flex-col gap-4">
        <fieldset className="flex flex-col">
          <legend className="mb-3 text-xs font-medium uppercase tracking-[0.14em] text-white/45">Moedas disponíveis</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CRYPTO_LIST.map((option) => {
              const active = option.id === cryptoType
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onCryptoTypeChange(option.id)}
                  aria-pressed={active}
                  className={`relative flex min-h-[72px] items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors ${
                    active
                      ? "border-[#2190ff] bg-[#2190ff]/10"
                      : "border-white/8 bg-white/[0.03] hover:border-white/16"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-bold text-white"
                    style={{ backgroundColor: option.color }}
                  >
                    {option.glyph}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5 pr-5">
                    <span className="truncate text-sm font-semibold text-white">{option.name}</span>
                    <span className="text-xs leading-snug text-white/45">
                      {option.symbol === option.network ? `Rede ${option.network}` : `${option.symbol} · rede ${option.network}`}
                    </span>
                  </span>
                  {active && (
                    <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#2190ff]">
                      <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="rounded-2xl border border-white/10 bg-[#0B0F14] px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="crypto-amount" className="text-sm text-white/55">
              Valor do depósito
            </label>
            <p className="text-xs text-white/40">{`Mín. US$ ${minUsd}`}</p>
          </div>
          <div className="mt-3 flex items-end gap-2">
            <span className="pb-1 text-lg font-medium leading-none text-white/35">US$</span>
            <input
              id="crypto-amount"
              type="number"
              inputMode="decimal"
              min={minUsd}
              step="1"
              value={amountUsd}
              onChange={(e) => onAmountUsdChange(e.target.value)}
              placeholder={String(minUsd)}
              className="w-full min-w-0 bg-transparent font-mono text-4xl font-semibold leading-none tabular-nums text-white outline-none placeholder:text-white/15 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
          </div>
        </div>

        <div className="flex items-end justify-between gap-3 rounded-2xl bg-[#0B0F14] px-4 py-4">
          <div className="min-w-0">
            <p className="text-sm text-white/55">Equivalente em reais</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">R$ {amountBrl}</p>
          </div>
          <p className="shrink-0 text-right text-xs text-white/40">
            {`1 USD = R$ ${USD_TO_BRL.toFixed(2)}`}
          </p>
        </div>

        <button
          type="button"
          onClick={onShowQR}
          disabled={Number(amountUsd) < minUsd}
          className="w-full rounded-xl bg-[#2190ff] py-3.5 font-semibold text-white transition-colors hover:bg-[#1a7ae6] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Continuar com {crypto.symbol}
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-xl border border-[#1F2933] bg-[#121826] p-6">
        <div className="flex flex-col gap-1 text-center">
          <h3 className="text-lg font-semibold text-white">Depósito {crypto.name}</h3>
          <p className="text-sm text-[#9CA3AF]">
            Envie o equivalente a{" "}
            <span className="font-bold" style={{ color: crypto.color }}>
              ${amountUsd} USD em {crypto.symbol}
            </span>{" "}
            para a carteira abaixo
          </p>
        </div>

        <div className="flex justify-center">
          <div className="rounded-xl bg-white p-4">
            <QRCodeSVG value={crypto.wallet} size={180} level="H" />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9CA3AF]">Carteira</span>
            <span
              className="rounded-full px-2 py-0.5 font-semibold"
              style={{ color: crypto.color, backgroundColor: `${crypto.color}1A` }}
            >
              Rede {crypto.network}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-[#0B0F14] p-3">
            <code className="flex-1 break-all font-mono text-xs text-white">{crypto.wallet}</code>
            <button
              type="button"
              onClick={copyWallet}
              aria-label="Copiar endereço da carteira"
              className="rounded-lg bg-[#1A2332] p-2 transition-colors hover:bg-[#2A3442]"
            >
              {copied ? <Check className="h-4 w-4 text-[#2190ff]" /> : <Copy className="h-4 w-4 text-[#9CA3AF]" />}
            </button>
          </div>
        </div>

        <ul className="flex flex-col gap-2 border-t border-[#1F2933] pt-3 text-xs leading-relaxed text-[#9CA3AF]">
          <li>Envie apenas {crypto.symbol} para este endereço.</li>
          <li>Use somente a rede {crypto.network}. Envios em outra rede são perdidos.</li>
        </ul>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-[#1F2933] bg-[#121826] p-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="crypto-tx" className="text-sm font-medium text-white">
            Após enviar, informe o hash da transação (TX Hash)
          </label>
          <input
            id="crypto-tx"
            type="text"
            value={txHash}
            onChange={(e) => onTxHashChange(e.target.value)}
            placeholder="Cole o hash da transação"
            className="w-full rounded-lg border border-[#1F2933] bg-[#0B0F14] px-4 py-3 font-mono text-sm text-white placeholder:text-[#4B5563] focus:border-[#2190ff] focus:outline-none"
          />
          <p className="text-xs text-[#6B7280]">Copie o hash na sua carteira ou exchange. O depósito é aprovado manualmente pela nossa equipe.</p>
        </div>

        <button
          type="button"
          onClick={onSubmit}
          disabled={loading || !txHash.trim()}
          className="flex w-full items-center justify-center gap-2 rounded-xl py-3 font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          style={{ backgroundColor: crypto.color }}
        >
          {loading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Registrando...</span>
            </>
          ) : (
            <span>Confirmar depósito de ${amountUsd} em {crypto.symbol}</span>
          )}
        </button>

        <button
          type="button"
          onClick={onBack}
          className="w-full py-2 text-sm text-[#9CA3AF] transition-colors hover:text-white"
        >
          Voltar e alterar valor
        </button>
      </div>
    </div>
  )
}
