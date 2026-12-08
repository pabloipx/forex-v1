"use client"

import type React from "react"
import { useState, useMemo, useCallback, useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { ChevronLeft, Copy, Check, Loader2, Clock, RefreshCw, CreditCard, XCircle } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { CRYPTO_MIN_USD, USD_TO_BRL, type CryptoType } from "@/lib/deposit/crypto"
import { ExchangeDeposit } from "@/components/deposit/exchange-deposit"
import { fmtBrl, fmtUsd, usdToBrlClient, useUsdBrlQuote } from "@/components/deposit/pix-conversion"
import useSWR from "swr"

const QUICK_AMOUNTS = [50, 100, 500, 1000, 5000, 10000, 50000, 100000]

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

type DepositMethod = "pix" | "card" | "crypto"

export default function DepositPage() {
  const router = useRouter()
  const [method, setMethod] = useState<DepositMethod>("crypto")
  const [amount, setAmount] = useState("50,00")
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

  // Card state
  const [cardName, setCardName] = useState("")
  const [cardNumber, setCardNumber] = useState("")
  const [cardExpiry, setCardExpiry] = useState("")
  const [cardCvv, setCardCvv] = useState("")
  const [cardCpf, setCardCpf] = useState("")
  const [cardAmountSelected, setCardAmountSelected] = useState(false)
  const [cardSuccess, setCardSuccess] = useState(false)
  const [cardProcessing, setCardProcessing] = useState(false)
  const [processingStep, setProcessingStep] = useState(0)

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

  const formatCurrency = useCallback((value: string) => {
    const numbers = value.replace(/\D/g, "")
    if (!numbers) return ""
    const numberValue = Number.parseInt(numbers) / 100
    return numberValue.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }, [])

  const handleAmountChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const formatted = formatCurrency(e.target.value)
      setAmount(formatted)
    },
    [formatCurrency],
  )

  const handleQuickAmount = useCallback((value: number) => {
    setAmount(value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
    if (method === "card") setCardAmountSelected(true)
  }, [method])

  const parseAmount = useCallback(() => {
    return Number.parseFloat(amount.replace(/\./g, "").replace(",", "."))
  }, [amount])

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

  // Format card number with spaces
  const formatCardNumber = (value: string) => {
    const clean = value.replace(/\D/g, "").slice(0, 16)
    return clean.replace(/(\d{4})(?=\d)/g, "$1 ")
  }

  // Format expiry as MM/AA
  const formatExpiry = (value: string) => {
    const clean = value.replace(/\D/g, "").slice(0, 4)
    if (clean.length >= 3) {
      return clean.slice(0, 2) + "/" + clean.slice(2)
    }
    return clean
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

  const handleCardDeposit = async () => {
    if (!acceptTerms) {
      setError("Voce precisa aceitar os termos e condicoes")
      return
    }

    const depositAmount = parseAmount()
    if (!depositAmount || depositAmount < 50) {
      setError("Valor minimo de R$ 50,00")
      return
    }

    if (!cardName.trim() || cardName.trim().length < 3) {
      setError("Informe o nome completo do titular")
      return
    }

    const cleanNum = cardNumber.replace(/\s/g, "")
    if (cleanNum.length < 13) {
      setError("Numero do cartao invalido")
      return
    }

    if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
      setError("Data de validade invalida")
      return
    }

    const cleanCvv = cardCvv.replace(/\D/g, "")
    if (cleanCvv.length < 3) {
      setError("CVV invalido")
      return
    }

    const cleanCpf = cardCpf.replace(/\D/g, "")
    if (!isValidCpf(cleanCpf)) {
      setError("CPF invalido. Confira os numeros e tente novamente.")
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch("/api/deposit/card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: cardName.trim(),
          cardNumber: cleanNum,
          expiryDate: cardExpiry,
          cvv: cleanCvv,
          cpf: cleanCpf,
          amount: depositAmount,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Erro ao processar deposito")

      // Show processing animation
      setIsLoading(false)
      setCardProcessing(true)
      setProcessingStep(0)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao processar deposito")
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

  // Processing animation steps
  useEffect(() => {
    if (!cardProcessing) return

    const steps = [
      { delay: 1500, step: 1 }, // Verificando dados...
      { delay: 3000, step: 2 }, // Contactando operadora...
      { delay: 5000, step: 3 }, // Processando pagamento...
      { delay: 7000, step: 4 }, // Aguardando resposta...
      { delay: 9000, step: 5 }, // Declined
    ]

    const timers = steps.map(({ delay, step }) =>
      setTimeout(() => {
        if (step === 5) {
          setCardProcessing(false)
          setCardSuccess(true)
        } else {
          setProcessingStep(step)
        }
      }, delay)
    )

    return () => timers.forEach(clearTimeout)
  }, [cardProcessing])

  const handleNewDeposit = () => {
    setPixData(null)
    setCardSuccess(false)
    setCardProcessing(false)
    setProcessingStep(0)
    setError(null)
  }

  const handleApplyPromo = () => {
    if (!promoCode.trim()) return
    setPromoMsg("Código promocional inválido ou expirado.")
  }

  const pixCode = pixData?.copy_paste || pixData?.qr_code || ""

  const processingMessages = [
    "Verificando dados do cartao...",
    "Conectando com a operadora...",
    "Processando pagamento...",
    "Aguardando resposta da operadora...",
  ]

  // Card processing animation screen
  if (cardProcessing) {
    return (
      <div className="min-h-screen bg-[#0B0F14]">
        <div className="sticky top-0 z-10 px-4 py-4 flex items-center gap-3 border-b border-[#1F2933] bg-[#0B0F14]">
          <div className="p-2 -ml-2">
            <ChevronLeft className="w-6 h-6 text-white/20" />
          </div>
          <h1 className="text-xl font-bold text-white">Deposito via Cartao</h1>
        </div>
        <div className="px-4 py-16 max-w-xl mx-auto text-center">
          {/* Animated spinner */}
          <div className="relative w-24 h-24 mx-auto mb-8">
            <div className="absolute inset-0 rounded-full border-4 border-[#1F2933]" />
            <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-[#2190ff] animate-spin" />
            <div className="absolute inset-3 rounded-full border-4 border-transparent border-t-[#2190ff]/50 animate-spin" style={{ animationDirection: "reverse", animationDuration: "1.5s" }} />
            <div className="absolute inset-0 flex items-center justify-center">
              <CreditCard className="w-8 h-8 text-[#2190ff]" />
            </div>
          </div>

          <h2 className="text-xl font-bold text-white mb-3">Processando pagamento</h2>
          <p className="text-white/60 mb-2">Valor: R$ {amount}</p>

          {/* Step indicators */}
          <div className="mt-8 space-y-3 text-left max-w-xs mx-auto">
            {processingMessages.map((msg, i) => (
              <div
                key={i}
                className={`flex items-center gap-3 transition-all duration-500 ${
                  processingStep > i
                    ? "opacity-100"
                    : processingStep === i
                      ? "opacity-100"
                      : "opacity-20"
                }`}
              >
                {processingStep > i ? (
                  <div className="w-5 h-5 rounded-full bg-[#2190ff]/20 flex items-center justify-center flex-shrink-0">
                    <Check className="w-3 h-3 text-[#2190ff]" />
                  </div>
                ) : processingStep === i ? (
                  <Loader2 className="w-5 h-5 text-[#2190ff] animate-spin flex-shrink-0" />
                ) : (
                  <div className="w-5 h-5 rounded-full border border-[#1F2933] flex-shrink-0" />
                )}
                <span className={`text-sm ${processingStep >= i ? "text-white" : "text-white/40"}`}>
                  {msg}
                </span>
              </div>
            ))}
          </div>

          <p className="text-white/30 text-xs mt-8">Nao feche esta tela</p>
        </div>
      </div>
    )
  }

  // Card declined screen
  if (cardSuccess) {
    return (
      <div className="min-h-screen bg-[#0B0F14]">
        <div className="sticky top-0 z-10 px-4 py-4 flex items-center gap-3 border-b border-[#1F2933] bg-[#0B0F14]">
          <button onClick={handleNewDeposit} className="p-2 -ml-2">
            <ChevronLeft className="w-6 h-6 text-white" />
          </button>
          <h1 className="text-xl font-bold text-white">Deposito via Cartao</h1>
        </div>
        <div className="px-4 py-12 max-w-xl mx-auto text-center">
          <div className="w-20 h-20 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-6">
            <XCircle className="w-10 h-10 text-red-500" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">Pagamento recusado</h2>
          <p className="text-white/60 mb-2">Valor: R$ {amount}</p>
          <p className="text-white/40 text-sm mb-8">
            A processadora do seu cartao recusou a transacao. Por favor, tente novamente mais tarde ou utilize outro metodo de pagamento.
          </p>
          <div className="flex flex-col gap-3">
            <button
              onClick={handleNewDeposit}
              className="w-full py-4 rounded-xl font-semibold text-white bg-[#2190ff] hover:bg-[#0b5ed7] transition-colors"
            >
              Tentar novamente
            </button>
            <button
              onClick={() => router.push("/futures")}
              className="w-full py-4 rounded-xl font-semibold text-white bg-[#1A2332] border border-[#1F2933] hover:border-[#2190ff] transition-colors"
            >
              Voltar para o Trade
            </button>
          </div>
        </div>
      </div>
    )
  }

  // PIX QR Code screen
  if (pixData) {
    return (
      <div className="min-h-screen bg-[#0B0F14]">
        <div className="sticky top-0 z-10 px-4 py-4 flex items-center gap-3 border-b border-[#1F2933] bg-[#0B0F14]">
          <button onClick={handleNewDeposit} className="p-2 -ml-2">
            <ChevronLeft className="w-6 h-6 text-white" />
          </button>
          <h1 className="text-xl font-bold text-white">Pagamento PIX</h1>
        </div>

        <div className="px-4 py-6 space-y-6 max-w-xl mx-auto">
          {timeLeft !== null && timeLeft > 0 && (
            <div className="flex items-center justify-center gap-2 text-[#F59E0B]">
              <Clock className="w-5 h-5" />
              <span className="font-mono text-lg">Expira em {formatTime(timeLeft)}</span>
            </div>
          )}

          <div className="flex flex-col items-center gap-3 text-center">
            <div>
              <p className="text-[#9CA3AF] text-sm">Valor a pagar via PIX</p>
              <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-white">
                {`R$ ${fmtBrl(pixData.amount_brl)}`}
              </p>
            </div>
            <div className="flex w-full items-center justify-between rounded-xl border border-[#1F2933] bg-[#121826] px-4 py-3 text-left">
              <div>
                <p className="text-xs text-[#9CA3AF]">Crédito no saldo</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-[#2190ff]">
                  {`US$ ${fmtUsd(pixData.amount_usd)}`}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#9CA3AF]">Cotação travada</p>
                <p className="font-mono text-sm tabular-nums text-white">
                  {`R$ ${pixData.fx_rate.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`}
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <div className="bg-white p-4 rounded-2xl">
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

          <div className="text-center space-y-1">
            <p className="text-white font-medium">Escaneie o QR Code</p>
            <p className="text-[#9CA3AF] text-sm">Abra o app do seu banco e escaneie o codigo acima</p>
          </div>

          {pixCode && (
            <div className="space-y-3">
              <p className="text-sm text-[#9CA3AF] text-center">Ou copie o codigo PIX:</p>
              <div className="bg-[#121826] border border-[#1F2933] rounded-xl p-4 max-h-32 overflow-y-auto">
                <p className="text-white text-xs font-mono break-all leading-relaxed select-all">{pixCode}</p>
              </div>
              <button
                onClick={handleCopyPaste}
                className="w-full py-4 rounded-xl font-semibold text-white bg-[#2190ff] hover:bg-[#4da6ff] transition-colors flex items-center justify-center gap-2"
              >
                {copied ? (
                  <>
                    <Check className="w-5 h-5" />
                    <span>Codigo copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-5 h-5" />
                    <span>Copiar codigo PIX</span>
                  </>
                )}
              </button>
            </div>
          )}

          <button
            onClick={handleCheckStatus}
            disabled={checkingStatus}
            className="w-full py-4 rounded-xl font-semibold text-white bg-[#1A2332] border border-[#1F2933] hover:border-[#2190ff] transition-colors flex items-center justify-center gap-2"
          >
            {checkingStatus ? <Loader2 className="w-5 h-5 animate-spin" /> : <RefreshCw className="w-5 h-5" />}
            <span>Ja fiz o pagamento</span>
          </button>

          <div className="bg-[#121826] border border-[#1F2933] rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-[#2190ff] mt-2 flex-shrink-0" />
              <div>
                <p className="text-white text-sm font-medium">Pagamento instantaneo</p>
                <p className="text-[#9CA3AF] text-xs">Seu saldo sera creditado automaticamente apos a confirmacao</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-[#2190ff] mt-2 flex-shrink-0" />
              <div>
                <p className="text-white text-sm font-medium">Seguro e protegido</p>
                <p className="text-[#9CA3AF] text-xs">Todas as transacoes sao criptografadas</p>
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
        setMethod(method === "crypto" ? (pixEnabled ? "pix" : "card") : "crypto")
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
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMethod("pix")}
              disabled={!pixEnabled}
              className={`h-9 rounded-full border px-4 text-sm font-medium ${method === "pix" ? "border-[#121214]" : "border-[#e6e8eb] text-[#81858c]"}`}
            >
              PIX
            </button>
            <button
              type="button"
              onClick={() => setMethod("card")}
              className={`h-9 rounded-full border px-4 text-sm font-medium ${method === "card" ? "border-[#121214]" : "border-[#e6e8eb] text-[#81858c]"}`}
            >
              Cartão
            </button>
          </div>

          {method === "pix" ? (
            <>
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
            </>
          ) : (
            <>
              <div>
                <label htmlFor="card-amount" className="mb-2 block text-sm text-[#81858c]">Valor</label>
                <input
                  id="card-amount"
                  value={amount}
                  onChange={handleAmountChange}
                  className="h-12 w-full rounded-lg bg-[#f3f5f7] px-4 text-sm outline-none"
                  inputMode="numeric"
                />
              </div>
              <input aria-label="Nome do titular" value={cardName} onChange={(e) => setCardName(e.target.value)} placeholder="Nome do titular" autoComplete="cc-name" className="h-12 w-full rounded-lg bg-[#f3f5f7] px-4 text-sm outline-none" />
              <input aria-label="Número do cartão" value={cardNumber} onChange={(e) => setCardNumber(formatCardNumber(e.target.value))} placeholder="Número do cartão" inputMode="numeric" autoComplete="cc-number" className="h-12 w-full rounded-lg bg-[#f3f5f7] px-4 font-mono text-sm outline-none" />
              <div className="grid grid-cols-2 gap-3">
                <input aria-label="Validade" value={cardExpiry} onChange={(e) => setCardExpiry(formatExpiry(e.target.value))} placeholder="MM/AA" inputMode="numeric" autoComplete="cc-exp" className="h-12 rounded-lg bg-[#f3f5f7] px-4 font-mono text-sm outline-none" />
                <input aria-label="CVV" value={cardCvv} onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="CVV" inputMode="numeric" autoComplete="cc-csc" className="h-12 rounded-lg bg-[#f3f5f7] px-4 font-mono text-sm outline-none" />
              </div>
              <input aria-label="CPF do titular" value={cardCpf} onChange={(e) => setCardCpf(formatCpf(e.target.value))} placeholder="CPF do titular" inputMode="numeric" className="h-12 w-full rounded-lg bg-[#f3f5f7] px-4 text-sm outline-none" />
            </>
          )}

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
            onClick={method === "pix" ? handlePixDeposit : handleCardDeposit}
            disabled={!acceptTerms || isLoading || (method === "pix" ? !pixAmountValid : parseAmount() < 50)}
            className="inline-flex h-11 w-fit items-center gap-2 rounded-lg bg-[#121214] px-5 text-sm font-semibold text-white disabled:opacity-40"
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {method === "pix" ? "Gerar PIX" : "Pagar com cartão"}
          </button>
        </div>
      }
    />
  )
}
