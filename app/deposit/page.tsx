"use client"

import type React from "react"
import { useState, useMemo, useCallback, useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { ChevronLeft, Copy, Check, Loader2, Clock, RefreshCw } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { CRYPTO_MIN_USD, USD_TO_BRL, type CryptoType } from "@/lib/deposit/crypto"
import { ExchangeDeposit } from "@/components/deposit/exchange-deposit"
import { ExchangeTopbar } from "@/components/deposit/exchange-topbar"
import { fmtBrl, fmtUsd, usdToBrlClient, useUsdBrlQuote } from "@/components/deposit/pix-conversion"
import useSWR from "swr"

interface DepositMethodsResponse {
  pix_enabled?: boolean
  crypto_min_usd?: number
  min_deposit_usd?: number
  max_deposit_usd?: number
}

const jsonFetcher = (url: string) => fetch(url).then((r) => r.json())

interface PixPaymentData {
  deposit_id: string
  transaction_id: string
  qr_code: string
  qr_code_base64?: string
  copy_paste: string
  amount_usd: number
  amount_brl: number
  fx_rate: number
  expires_at?: string
}

type DepositMethod = "pix" | "crypto"

export default function DepositPage() {
  const router = useRouter()
  const [method, setMethod] = useState<DepositMethod>("crypto")
  const [acceptTerms, setAcceptTerms] = useState(false)
  // Codigo promocional ja validado pelo servidor; enviado junto ao gerar o PIX.
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [promoCode, setPromoCode] = useState("")
  const [promoMsg, setPromoMsg] = useState<string | null>(null)

  // PIX state
  const [pixData, setPixData] = useState<PixPaymentData | null>(null)
  const [pixCpf, setPixCpf] = useState("")
  const [copied, setCopied] = useState(false)
  const [timeLeft, setTimeLeft] = useState<number | null>(null)
  const [checkingStatus, setCheckingStatus] = useState(false)

  // Deposit methods enabled state
  const cryptoEnabled = true
  const { data: methodsData, isLoading: methodsLoading } = useSWR<DepositMethodsResponse>(
    "/api/settings/deposit-methods",
    jsonFetcher,
    { revalidateOnFocus: false },
  )
  const pixEnabled = Boolean(methodsData?.pix_enabled)

  // PIX: o cliente escolhe o valor em dolar; o BRL e calculado pela cotacao ao vivo.
  const { data: fxQuote, error: fxError, isLoading: fxLoading, mutate: refreshQuote } = useUsdBrlQuote()
  const minDepositUsd = fxQuote?.min_deposit_usd ?? methodsData?.min_deposit_usd ?? 100
  const maxDepositUsd = fxQuote?.max_deposit_usd ?? methodsData?.max_deposit_usd ?? 20000
  const cryptoMinUsd = methodsData?.crypto_min_usd ?? CRYPTO_MIN_USD
  const [pixAmountUsd, setPixAmountUsd] = useState("100.00")
  const parsedPixUsd = Number(pixAmountUsd.replace(/,/g, "")) || 0
  const pixAmountBrl = fxQuote && parsedPixUsd > 0 ? usdToBrlClient(parsedPixUsd, fxQuote.rate) : 0
  const pixAmountValid = parsedPixUsd >= minDepositUsd && parsedPixUsd <= maxDepositUsd && Boolean(fxQuote)

  const [coinPicked, setCoinPicked] = useState(false)
  const [chain, setChain] = useState<string | null>(null)
  const [listRevision, setListRevision] = useState(0)
  
  // Crypto form state
  const [cryptoType, setCryptoType] = useState<CryptoType>("usdt")
  const [cryptoAmountUsd, setCryptoAmountUsd] = useState("")
  const [cryptoTxHash, setCryptoTxHash] = useState("")
  const [cryptoSuccess, setCryptoSuccess] = useState(false)
  const [cryptoLoading, setCryptoLoading] = useState(false)
  const [showCryptoQR, setShowCryptoQR] = useState(false)
  
  // Computed BRL value based on USD amount for crypto
  const cryptoAmountBrl = useMemo(() => {
    const usdAmount = Number(cryptoAmountUsd) || 0
    return (usdAmount * (fxQuote?.market_rate ?? USD_TO_BRL)).toFixed(2)
  }, [cryptoAmountUsd, fxQuote?.market_rate])

  const supabase = useMemo(
    () => createClient(),
    [],
  )

  // Timer de expiracao do QR Code
  useEffect(() => {
    if (!pixData?.expires_at) return

    const updateTimer = () => {
      const now = new Date().getTime()
      const expires = new Date(pixData.expires_at!).getTime()
      const diff = Math.max(0, Math.floor((expires - now) / 1000))
      setTimeLeft(diff)

      if (diff === 0) {
        setPixData(null)
        setError("QR Code expirado. Gere um novo.")
      }
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000)
    return () => clearInterval(interval)
  }, [pixData?.expires_at])

  // Verificar status do pagamento periodicamente
  useEffect(() => {
    if (!pixData?.deposit_id) return

    const checkStatus = async () => {
      try {
        const response = await fetch(`/api/pix?deposit_id=${pixData.deposit_id}`)
        const data = await response.json()

        if (data.status === "approved" || data.status === "completed") {
          alert("Pagamento confirmado! Seu saldo foi atualizado.")
          router.push("/futures")
        }
      } catch (err) {
        console.error("Erro ao verificar status:", err)
      }
    }

    const interval = setInterval(checkStatus, 5000)

    // Quando o cliente volta para a aba (ex.: acabou de pagar no app do banco), reconcilia os
    // depositos pendentes na hora e checa o status — sem esperar o proximo ciclo de 5s nem
    // depender do webhook chegar imediatamente.
    const onReturn = () => {
      if (document.visibilityState !== "visible") return
      fetch("/api/deposits/reconcile", { method: "POST" })
        .catch(() => {})
        .finally(checkStatus)
    }
    document.addEventListener("visibilitychange", onReturn)
    window.addEventListener("focus", onReturn)

    return () => {
      clearInterval(interval)
      document.removeEventListener("visibilitychange", onReturn)
      window.removeEventListener("focus", onReturn)
    }
  }, [pixData?.deposit_id, router])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }

  const handleCopyPaste = async () => {
    if (!pixData?.copy_paste) return
    try {
      await navigator.clipboard.writeText(pixData.copy_paste)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error("Erro ao copiar:", err)
    }
  }

  const handleCheckStatus = async () => {
    if (!pixData?.deposit_id) return
    setCheckingStatus(true)
    try {
      const response = await fetch(`/api/pix?deposit_id=${pixData.deposit_id}`)
      const data = await response.json()
      if (data.status === "approved" || data.status === "completed") {
        alert("Pagamento confirmado! Seu saldo foi atualizado.")
        router.push("/futures")
      } else {
        alert("Pagamento ainda nao confirmado. Aguarde alguns instantes.")
      }
    } catch (err) {
      console.error("Erro ao verificar status:", err)
    } finally {
      setCheckingStatus(false)
    }
  }

  // Format CPF as 000.000.000-00
  const formatCpf = (value: string) => {
    const clean = value.replace(/\D/g, "").slice(0, 11)
    if (clean.length > 9) return clean.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, "$1.$2.$3-$4")
    if (clean.length > 6) return clean.replace(/(\d{3})(\d{3})(\d{1,3})/, "$1.$2.$3")
    if (clean.length > 3) return clean.replace(/(\d{3})(\d{1,3})/, "$1.$2")
    return clean
  }

  // Valida CPF pelos digitos verificadores. A AmploPay rejeita CPF matematicamente invalido com
  // "Documento invalido" (GATEWAY_INVALID_DATA), entao barramos aqui antes de chamar o provedor.
  const isValidCpf = (raw: string): boolean => {
    const cpf = raw.replace(/\D/g, "")
    if (cpf.length !== 11) return false
    if (/^(\d)\1{10}$/.test(cpf)) return false // todos os digitos iguais
    let sum = 0
    for (let i = 0; i < 9; i++) sum += Number(cpf[i]) * (10 - i)
    let d1 = (sum * 10) % 11
    if (d1 === 10) d1 = 0
    if (d1 !== Number(cpf[9])) return false
    sum = 0
    for (let i = 0; i < 10; i++) sum += Number(cpf[i]) * (11 - i)
    let d2 = (sum * 10) % 11
    if (d2 === 10) d2 = 0
    return d2 === Number(cpf[10])
  }

  const handlePixDeposit = async () => {
    if (!acceptTerms) {
      setError("Voce precisa aceitar os termos e condicoes")
      return
    }
    if (!parsedPixUsd || parsedPixUsd < minDepositUsd) {
      setError(`Depósito mínimo de US$ ${fmtUsd(minDepositUsd)}`)
      return
    }
    if (parsedPixUsd > maxDepositUsd) {
      setError(`Depósito máximo de US$ ${fmtUsd(maxDepositUsd)}`)
      return
    }
    if (!fxQuote) {
      setError("Cotação do dólar indisponível. Tente novamente em instantes.")
      return
    }

    const cleanCpf = pixCpf.replace(/\D/g, "")
    if (!isValidCpf(cleanCpf)) {
      setError("CPF invalido. Confira os numeros e tente novamente.")
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch("/api/pix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountUsd: parsedPixUsd,
          promoCode: appliedPromoCode,
          cpf: cleanCpf,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Erro ao processar deposito")

      setPixData({
        deposit_id: data.deposit_id,
        transaction_id: data.transaction_id,
        qr_code: data.qr_code || data.copy_paste,
        qr_code_base64: data.qr_code_base64 || "",
        copy_paste: data.copy_paste || data.qr_code,
        amount_usd: Number(data.amount_usd),
        amount_brl: Number(data.amount_brl),
        fx_rate: Number(data.fx_rate),
        expires_at: data.expires_at,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao processar deposito")
    } finally {
      setIsLoading(false)
    }
  }

  // Show crypto QR code after validating amount
  const handleShowCryptoQR = () => {
    const numAmount = Number(cryptoAmountUsd)
    if (!numAmount || numAmount < cryptoMinUsd) {
      setError(`Valor mínimo de $${cryptoMinUsd} USD (R$ ${(cryptoMinUsd * USD_TO_BRL).toFixed(2)})`)
      return
    }
    setError(null)
    setShowCryptoQR(true)
  }

  const handleCryptoDeposit = async () => {
    const numAmount = Number(cryptoAmountUsd)
    if (!numAmount || numAmount < cryptoMinUsd) {
      setError(`Valor mínimo de $${cryptoMinUsd} USD`)
      return
    }

    if (!cryptoTxHash.trim() || cryptoTxHash.trim().length < 10) {
      setError("Informe o hash da transacao (TX Hash)")
      return
    }

    setCryptoLoading(true)
    setError(null)

    try {
      const response = await fetch("/api/deposit/crypto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountUsd: numAmount,
          cryptoType,
          txHash: cryptoTxHash.trim(),
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Erro ao registrar deposito")

      setCryptoSuccess(true)
      setListRevision((n) => n + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao registrar deposito")
    } finally {
      setCryptoLoading(false)
    }
  }

  const handleNewDeposit = () => {
    setPixData(null)
    setError(null)
  }

  const handleApplyPromo = () => {
    if (!promoCode.trim()) return
    setPromoMsg("Código promocional inválido ou expirado.")
  }

  const pixCode = pixData?.copy_paste || pixData?.qr_code || ""

  // PIX QR Code screen
  if (pixData) {
    return (
      <div className="min-h-screen bg-white font-sans text-[#121214]">
        <ExchangeTopbar />
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-[#e6e8eb] bg-white px-4 py-4">
          <button
            type="button"
            onClick={handleNewDeposit}
            aria-label="Voltar ao depósito"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e8eb] text-[#121214] hover:bg-[#f7f8fa]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h1 className="text-xl font-bold">Pagamento PIX</h1>
        </div>

        <div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
          {timeLeft !== null && timeLeft > 0 && (
            <div className="flex items-center justify-center gap-2 text-[#c2410c]">
              <Clock className="h-5 w-5" />
              <span className="font-mono text-lg">Expira em {formatTime(timeLeft)}</span>
            </div>
          )}

          <div className="flex flex-col items-center gap-3 text-center">
            <div>
              <p className="text-sm text-[#81858c]">Valor a pagar via PIX</p>
              <p className="mt-1 font-mono text-3xl font-bold tabular-nums">
                {`R$ ${fmtBrl(pixData.amount_brl)}`}
              </p>
            </div>
            <div className="flex w-full items-center justify-between rounded-xl bg-[#f7f8fa] px-4 py-3 text-left">
              <div>
                <p className="text-xs text-[#81858c]">Crédito no saldo</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-[#2190ff]">
                  {`US$ ${fmtUsd(pixData.amount_usd)}`}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#81858c]">Cotação travada</p>
                <p className="font-mono text-sm tabular-nums">
                  {`R$ ${pixData.fx_rate.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`}
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <div className="rounded-2xl border border-[#e6e8eb] bg-white p-4">
              {pixData?.qr_code_base64 ? (
                <img
                  src={`data:image/png;base64,${pixData.qr_code_base64}`}
                  alt="QR Code PIX"
                  width={220}
                  height={220}
                  className="w-[220px] h-[220px]"
                />
              ) : pixCode ? (
                <QRCodeSVG value={pixCode} size={220} level="M" includeMargin={false} bgColor="#ffffff" fgColor="#000000" />
              ) : (
                <div className="w-[220px] h-[220px] flex items-center justify-center text-gray-500 text-center p-4">
                  <p>QR Code nao disponivel. Use o codigo abaixo.</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1 text-center">
            <p className="font-medium">Escaneie o QR Code</p>
            <p className="text-sm text-[#81858c]">Abra o app do seu banco e escaneie o código acima</p>
          </div>

          {pixCode && (
            <div className="flex flex-col gap-3">
              <p className="text-center text-sm text-[#81858c]">Ou copie o código PIX:</p>
              <div className="max-h-32 overflow-y-auto rounded-xl bg-[#f7f8fa] p-4">
                <p className="select-all break-all font-mono text-xs leading-relaxed">{pixCode}</p>
              </div>
              <button
                type="button"
                onClick={handleCopyPaste}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#121214] py-4 font-semibold text-white transition-opacity hover:opacity-90"
              >
                {copied ? (
                  <>
                    <Check className="w-5 h-5" />
                    <span>Código copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-5 h-5" />
                    <span>Copiar código PIX</span>
                  </>
                )}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleCheckStatus}
            disabled={checkingStatus}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#e6e8eb] bg-[#f7f8fa] py-4 font-semibold text-[#121214] transition-colors hover:bg-[#f3f5f7] disabled:opacity-60"
          >
            {checkingStatus ? <Loader2 className="h-5 w-5 animate-spin" /> : <RefreshCw className="h-5 w-5" />}
            <span>Já fiz o pagamento</span>
          </button>

          <div className="flex flex-col gap-3 rounded-xl bg-[#f7f8fa] p-4">
            <div className="flex items-start gap-3">
              <div className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#2190ff]" />
              <div>
                <p className="text-sm font-medium">Pagamento instantâneo</p>
                <p className="text-xs text-[#81858c]">Seu saldo será creditado automaticamente após a confirmação</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#2190ff]" />
              <div>
                <p className="text-sm font-medium">Seguro e protegido</p>
                <p className="text-xs text-[#81858c]">Todas as transações são criptografadas</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <ExchangeDeposit
      fiat={method !== "crypto"}
      onToggleFiat={() => {
        setMethod(method === "crypto" ? "pix" : "crypto")
        setError(null)
        setShowCryptoQR(false)
      }}
      pixEnabled={pixEnabled}
      coin={coinPicked ? cryptoType : null}
      onCoinChange={(id) => {
        setCryptoType(id)
        setCoinPicked(true)
        setChain(null)
        setShowCryptoQR(false)
        setError(null)
      }}
      chain={chain}
      onChainChange={(next) => {
        setChain(next)
        setShowCryptoQR(false)
      }}
      amountUsd={cryptoAmountUsd}
      onAmountUsdChange={setCryptoAmountUsd}
      amountBrl={cryptoAmountBrl}
      minUsd={cryptoMinUsd}
      txHash={cryptoTxHash}
      onTxHashChange={setCryptoTxHash}
      showAddress={showCryptoQR}
      onShowAddress={handleShowCryptoQR}
      onHideAddress={() => setShowCryptoQR(false)}
      onSubmitCrypto={handleCryptoDeposit}
      cryptoLoading={cryptoLoading}
      cryptoSuccess={cryptoSuccess}
      onFinish={() => router.push("/trade")}
      error={error}
      refreshKey={listRevision}
      fiatPanel={
        <div className="flex max-w-xl flex-col gap-5">
          <div>
            <label htmlFor="pix-usd" className="mb-2 block text-sm text-[#81858c]">Valor em USD</label>
            <input
              id="pix-usd"
              value={pixAmountUsd}
              onChange={(e) => setPixAmountUsd(e.target.value.replace(/[^\d.,]/g, ""))}
              className="h-12 w-full rounded-lg bg-[#f3f5f7] px-4 text-sm outline-none"
              inputMode="decimal"
            />
            <p className="mt-2 text-xs text-[#81858c]">
              {fxQuote
                ? `Você paga R$ ${fmtBrl(pixAmountBrl)} · mín. US$ ${fmtUsd(minDepositUsd)}`
                : fxLoading
                  ? "Buscando cotação..."
                  : "Cotação indisponível"}
            </p>
          </div>
          <div>
            <label htmlFor="pix-cpf" className="mb-2 block text-sm text-[#81858c]">CPF do titular</label>
            <input
              id="pix-cpf"
              value={pixCpf}
              onChange={(e) => setPixCpf(formatCpf(e.target.value))}
              placeholder="000.000.000-00"
              inputMode="numeric"
              autoComplete="off"
              className="h-12 w-full rounded-lg bg-[#f3f5f7] px-4 text-sm outline-none"
            />
          </div>

          <div className="flex overflow-hidden rounded-lg bg-[#f3f5f7]">
            <input
              value={promoCode}
              onChange={(e) => {
                setPromoCode(e.target.value)
                setPromoMsg(null)
              }}
              placeholder="Código promocional"
              aria-label="Código promocional"
              className="h-12 min-w-0 flex-1 bg-transparent px-4 text-sm outline-none"
            />
            <button type="button" onClick={handleApplyPromo} className="px-4 text-sm font-semibold text-[#121214]">
              Aplicar
            </button>
          </div>
          {promoMsg ? <p className="text-xs text-[#81858c]">{promoMsg}</p> : null}

          <label className="flex items-start gap-3 text-sm text-[#121214]">
            <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-1" />
            Concordo com os termos deste depósito.
          </label>

          <button
            type="button"
            onClick={handlePixDeposit}
            disabled={!acceptTerms || isLoading || !pixAmountValid}
            className="inline-flex h-11 w-fit items-center gap-2 rounded-lg bg-[#121214] px-5 text-sm font-semibold text-white disabled:opacity-40"
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Gerar PIX
          </button>
        </div>
      }
    />
  )
}
