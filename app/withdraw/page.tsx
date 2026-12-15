"use client"

import type React from "react"
import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { AlertCircle, ArrowLeft, Check, CheckCircle2, Lock, ShieldCheck, UserRound } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { PROFILE_COLUMNS, profileCompletion, type ProfileFields } from "@/lib/profile-completeness"
import { cn } from "@/lib/utils"
import useSWR from "swr"
import { WithdrawHistory } from "@/components/withdraw/withdraw-history"
import { ExchangeTopbar } from "@/components/deposit/exchange-topbar"

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000, 5000]
const DEFAULT_MIN_WITHDRAWAL = 100

const limitsFetcher = (url: string) => fetch(url).then((r) => r.json() as Promise<{ min_withdraw_usd?: number }>)

type Method = "pix" | "crypto"
type Crypto = "usdt" | "btc"
type PixKeyType = "cpf" | "email" | "phone" | "random"

const PIX_TYPES: { value: PixKeyType; label: string; placeholder: string }[] = [
  { value: "cpf", label: "CPF", placeholder: "000.000.000-00" },
  { value: "email", label: "E-mail", placeholder: "seu@email.com" },
  { value: "phone", label: "Celular", placeholder: "(00) 00000-0000" },
  { value: "random", label: "Aleatória", placeholder: "Chave aleatória" },
]

const brl = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const panel = "rounded-xl border border-[#e6e8eb] bg-white"
const inputCls =
  "h-11 w-full rounded border border-[#e6e8eb] bg-[#f3f5f7] px-3 text-sm text-[#121214] outline-none transition-colors placeholder:text-[#81858c]/60 focus:border-[#2190ff] disabled:opacity-50"
const segBtn = (active: boolean) =>
  cn(
    "flex h-9 items-center justify-center rounded text-xs font-medium transition-colors disabled:opacity-40",
    active ? "bg-[#121214] text-white" : "bg-[#f3f5f7] text-[#81858c] hover:text-[#121214]",
  )

type DepositRollover = {
  lockedAmount: number
  rolloverRequired: number
  rolloverProgress: number
  remaining: number
  progressPercent: number
  depositsCount: number
}

type BonusRollover = { required: number; progress: number; remaining: number; cancelOnWithdrawal: boolean }

export default function WithdrawPage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const { data: limits } = useSWR("/api/settings/deposit-methods", limitsFetcher, { revalidateOnFocus: false })
  const MIN_WITHDRAWAL = limits?.min_withdraw_usd ?? DEFAULT_MIN_WITHDRAWAL

  const [method, setMethod] = useState<Method>("pix")
  const [amount, setAmount] = useState("")
  const [pixKey, setPixKey] = useState("")
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>("cpf")
  const [crypto, setCrypto] = useState<Crypto>("usdt")
  const [wallet, setWallet] = useState("")
  const [btcPrice, setBtcPrice] = useState<number | null>(null)

  const [balance, setBalance] = useState(0)
  const [bonusLocked, setBonusLocked] = useState(0)
  const [bonusRollover, setBonusRollover] = useState<BonusRollover | null>(null)
  const [depositRollover, setDepositRollover] = useState<DepositRollover | null>(null)
  const [withdrawalHours, setWithdrawalHours] = useState(72)
  const [profile, setProfile] = useState<ProfileFields | null>(null)
  const [kycStatus, setKycStatus] = useState("unverified")
  const [isVerified, setIsVerified] = useState(false)

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!success) return
    const timer = setTimeout(() => router.push("/futures"), 4000)
    return () => clearTimeout(timer)
  }, [success, router])

  useEffect(() => {
    let cancelled = false
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push("/auth/login?next=/withdraw")
        return
      }

      const [{ data: bal }, { data: prof }] = await Promise.all([
        supabase.from("user_balances").select("balance_real").eq("user_id", user.id).maybeSingle(),
        supabase
          .from("profiles")
          .select(`${PROFILE_COLUMNS}, kyc_status, is_verified, withdraw_limit_usd`)
          .eq("id", user.id)
          .maybeSingle(),
      ])
      if (cancelled) return
      setBalance(Number(bal?.balance_real ?? 0))
      const p = prof as (ProfileFields & { kyc_status?: string; is_verified?: boolean }) | null
      setProfile(p)
      setKycStatus(p?.kyc_status?.toLowerCase().trim() || "unverified")
      setIsVerified(p?.is_verified === true)

      // O servidor reaplica todas as travas no envio; aqui é só informativo.
      try {
        const res = await fetch("/api/promo/status")
        if (res.ok) {
          const promo = await res.json()
          if (promo.hasActiveBonus) {
            setBonusLocked(promo.lockedAmount)
            setBonusRollover({
              required: promo.rolloverRequired,
              progress: promo.rolloverProgress,
              remaining: promo.remaining,
              cancelOnWithdrawal: promo.cancelsOnWithdrawal,
            })
          }
          if (promo.depositRollover) setDepositRollover(promo.depositRollover)
          if (promo.withdrawalHours) setWithdrawalHours(promo.withdrawalHours)
        }
      } catch {}
      if (!cancelled) setLoading(false)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [router, supabase])

  // "Meus saques" (ou o link /withdraw#historico) pode ser usado antes de a página terminar de carregar;
  // o histórico só existe depois do carregamento, então a rolagem acontece aí.
  useEffect(() => {
    if (loading || window.location.hash !== "#historico") return
    requestAnimationFrame(() => document.getElementById("historico")?.scrollIntoView({ behavior: "smooth" }))
  }, [loading])

  const completion = profileCompletion(profile)
  const kycOk = kycStatus === "approved" || isVerified
  const depositLocked = depositRollover?.lockedAmount ?? 0
  const available = Math.max(0, balance - bonusLocked - depositLocked)
  const userLimit = Number((profile as { withdraw_limit_usd?: number | null } | null)?.withdraw_limit_usd ?? 0) || null
  const maxPerRequest = userLimit != null ? Math.min(available, userLimit) : available
  const blocked = !completion.complete || !kycOk

  const parsed = useMemo(() => (amount ? Number.parseFloat(amount.replace(/\./g, "").replace(",", ".")) : 0), [amount])

  useEffect(() => {
    if (method !== "crypto" || crypto !== "btc") return
    let cancelled = false
    fetch("/api/futures/tickers?d=BTCUSDT")
      .then((r) => r.json())
      .then((data) => {
        const price = Number(data?.tickers?.BTCUSDT?.price)
        if (!cancelled && Number.isFinite(price) && price > 0) setBtcPrice(price)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [method, crypto])

  const cryptoPayout = crypto === "usdt" ? parsed : btcPrice ? parsed / btcPrice : 0
  const cryptoLabel =
    crypto === "usdt"
      ? `${cryptoPayout.toFixed(2)} USDT`
      : btcPrice
        ? `${cryptoPayout.toFixed(8)} BTC`
        : "BTC"

  const onAmount = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const n = e.target.value.replace(/\D/g, "")
    setAmount(n ? brl(Number.parseInt(n, 10) / 100) : "")
  }, [])

  const validationError = (() => {
    if (!parsed) return null
    if (parsed < MIN_WITHDRAWAL) return `Valor mínimo para saque é US$ ${brl(MIN_WITHDRAWAL)}`
    if (parsed > available) return `Saldo disponível para saque: US$ ${brl(available)}`
    if (userLimit != null && parsed > userLimit) return `Seu limite de saque é de US$ ${brl(userLimit)} por solicitação`
    return null
  })()

  const destinationOk = method === "pix" ? pixKey.trim().length > 0 : /^0x[a-fA-F0-9]{40}$/.test(wallet.trim())
  const canSubmit = !blocked && !submitting && parsed >= MIN_WITHDRAWAL && parsed <= maxPerRequest && destinationOk

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setError("")
    setSubmitting(true)
    try {
      const res = await fetch("/api/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parsed,
          method,
          pixKey: pixKey.trim(),
          pixKeyType,
          cryptoType: crypto.toUpperCase(),
          cryptoWallet: wallet.trim(),
          holderName: profile?.full_name ?? "",
          document: profile?.document_number ?? "",
        }),
      })
      const result = await res.json()
      if (!res.ok) {
        setError(result.error || "Erro ao solicitar saque. Tente novamente.")
        return
      }
      setBalance(result.newBalance)
      setBonusLocked(0)
      setSuccess(true)
    } catch {
      setError("Erro de conexão ao solicitar saque. Tente novamente.")
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#f3f5f7] px-4 text-[#121214]">
        <div className="flex size-14 items-center justify-center rounded-full bg-[#16a34a]/10 text-[#16a34a]">
          <Check className="size-7" strokeWidth={3} aria-hidden="true" />
        </div>
        <h1 className="text-lg font-semibold">Saque solicitado</h1>
        <p className="max-w-xs text-center text-sm leading-relaxed text-[#81858c] text-pretty">
          {`O valor cairá na sua conta em até ${withdrawalHours} horas. Redirecionando...`}
        </p>
        <button
          type="button"
          onClick={() => {
            setSuccess(false)
            setAmount("")
            requestAnimationFrame(() => document.getElementById("historico")?.scrollIntoView({ behavior: "smooth" }))
          }}
          className="h-10 rounded border border-[#e6e8eb] px-4 text-sm font-medium text-[#121214] hover:bg-white"
        >
          Ver histórico de saques
        </button>
      </main>
    )
  }

  return (
    <div className="min-h-dvh bg-white font-sans text-[#121214]">
      <ExchangeTopbar />
      {loading ? (
        <div className="flex h-[60vh] items-center justify-center" role="status" aria-label="Carregando">
          <div className="size-6 animate-spin rounded-full border-2 border-[#e6e8eb] border-t-[#2190ff]" />
        </div>
      ) : (
        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8">
          <header className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => (window.history.length > 1 ? router.back() : router.push("/futures"))}
                aria-label="Voltar"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e8eb] text-[#121214] transition-colors hover:bg-[#f7f8fa]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <h1 className="text-balance text-3xl font-bold tracking-tight">Saque</h1>
            </div>
            <a
              href="#historico"
              onClick={(e) => {
                const el = document.getElementById("historico")
                if (!el) return
                e.preventDefault()
                window.history.replaceState(null, "", "#historico")
                el.scrollIntoView({ behavior: "smooth" })
              }}
              className="inline-flex h-10 items-center rounded-full border border-[#e6e8eb] px-4 text-sm font-medium hover:bg-[#f7f8fa]"
            >
              Meus saques
            </a>
          </header>
          <div className="mt-5 border-t border-[#f0f1f3]" />

          <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
            <form onSubmit={submit}>
              {blocked && <Requirements completion={completion} kycOk={kycOk} kycStatus={kycStatus} />}

              <fieldset disabled={blocked} className="disabled:opacity-50">
                <ol className="flex flex-col">
                  <FormStep index={1} title="Escolher o método" last={false}>
                    <div role="radiogroup" className="grid grid-cols-2 gap-2">
                      <MethodCard active={method === "pix"} onClick={() => setMethod("pix")} title="PIX" subtitle="Até 1 hora útil">
                        <Image src="/pix-logo.png" alt="" width={20} height={20} className="size-5 object-contain" />
                      </MethodCard>
                      <MethodCard active={method === "crypto"} onClick={() => setMethod("crypto")} title="Cripto" subtitle="USDT ou BTC · ERC-20">
                        <span className="font-mono text-sm font-bold text-[#121214]">{"₮"}</span>
                      </MethodCard>
                    </div>
                  </FormStep>

                  <FormStep index={2} title="Informar o valor" last={false}>
                    <div className="flex flex-col gap-2">
                      <p className="font-mono text-2xl font-semibold">{`US$ ${brl(available)}`}</p>
                      <p className="text-xs text-[#81858c]">Disponível para saque</p>
                      {(bonusLocked > 0 || depositLocked > 0) && (
                        <dl className="flex flex-col gap-1.5 text-xs">
                          <Row label="Saldo total" value={`US$ ${brl(balance)}`} />
                          {bonusLocked > 0 && <Row label="Bônus travado" value={`US$ ${brl(bonusLocked)}`} locked />}
                          {depositLocked > 0 && <Row label="Depósito travado" value={`US$ ${brl(depositLocked)}`} locked />}
                        </dl>
                      )}
                      <label htmlFor="amount" className="mt-2 flex items-center justify-between text-sm text-[#81858c]">
                        <span>Valor em USD</span>
                        <button
                          type="button"
                          onClick={() => setAmount(brl(Math.floor(maxPerRequest * 100) / 100))}
                          className="font-medium text-[#2190ff] hover:underline"
                        >
                          {`Máx. US$ ${brl(maxPerRequest)}`}
                        </button>
                      </label>
                      <input
                        id="amount"
                        inputMode="numeric"
                        value={amount}
                        onChange={onAmount}
                        placeholder="0,00"
                        className={cn(inputCls, "h-12 font-mono text-lg font-semibold")}
                        aria-invalid={!!validationError}
                        aria-describedby="amount-hint"
                      />
                      <p id="amount-hint" className={cn("text-xs", validationError ? "text-[#dc2626]" : "text-[#81858c]")}>
                        {validationError ??
                          (userLimit != null
                            ? `Mínimo US$ ${brl(MIN_WITHDRAWAL)} · Limite por saque US$ ${brl(userLimit)}`
                            : `Mínimo US$ ${brl(MIN_WITHDRAWAL)}`)}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {QUICK_AMOUNTS.map((v) => (
                          <button
                            key={v}
                            type="button"
                            disabled={v > maxPerRequest}
                            onClick={() => setAmount(brl(v))}
                            className="h-9 rounded-full border border-[#e6e8eb] px-3 font-mono text-sm text-[#81858c] hover:border-[#2190ff] hover:text-[#121214] disabled:opacity-30"
                          >
                            {v.toLocaleString("pt-BR")}
                          </button>
                        ))}
                      </div>
                    </div>
                  </FormStep>

                  <FormStep index={3} title="Confirmar os dados do saque" last>
                    <div className="flex flex-col gap-4">
                    {method === "pix" ? (
                <div className="flex flex-col gap-2">
                  <span className="text-xs text-[#81858c]">Tipo de chave</span>
                  <div role="radiogroup" className="grid grid-cols-4 gap-1 rounded bg-[#f3f5f7] p-1">
                    {PIX_TYPES.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        role="radio"
                        aria-checked={pixKeyType === t.value}
                        onClick={() => {
                          setPixKeyType(t.value)
                          if (t.value === "cpf" && profile?.document_number) setPixKey(profile.document_number)
                        }}
                        className={segBtn(pixKeyType === t.value)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="pix" className="sr-only">
                    Chave PIX
                  </label>
                  <input
                    id="pix"
                    value={pixKey}
                    onChange={(e) => setPixKey(e.target.value)}
                    placeholder={PIX_TYPES.find((t) => t.value === pixKeyType)?.placeholder}
                    className={inputCls}
                    autoComplete="off"
                  />
                  <p className="text-xs leading-relaxed text-[#81858c]">
                    {`A chave deve estar no nome de ${profile?.full_name || "titular da conta"}. Saques para terceiros são recusados.`}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <span className="text-xs text-[#81858c]">Moeda</span>
                  <div role="radiogroup" className="grid grid-cols-2 gap-1 rounded bg-[#f3f5f7] p-1">
                    {(["usdt", "btc"] as const).map((c) => (
                      <button key={c} type="button" role="radio" aria-checked={crypto === c} onClick={() => setCrypto(c)} className={segBtn(crypto === c)}>
                        {c === "usdt" ? "USDT · Tether" : "BTC · Bitcoin"}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="wallet" className="text-xs text-[#81858c]">
                    Endereço da carteira (ERC-20)
                  </label>
                  <input
                    id="wallet"
                    value={wallet}
                    onChange={(e) => setWallet(e.target.value)}
                    placeholder="0x..."
                    className={cn(inputCls, "font-mono")}
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={wallet.length > 0 && !destinationOk}
                  />
                  <p className={cn("text-xs leading-relaxed", wallet && !destinationOk ? "text-[#dc2626]" : "text-[#81858c]")}>
                    {wallet && !destinationOk
                      ? "Endereço inválido: deve começar com 0x e ter 42 caracteres."
                      : "Somente rede Ethereum (ERC-20). Envios para outra rede não podem ser recuperados."}
                  </p>
                  <div className="flex items-center justify-between rounded border border-[#e6e8eb] bg-[#f3f5f7] px-3 py-2">
                    <span className="text-xs text-[#81858c]">
                      {crypto === "usdt"
                        ? "1 USDT = US$ 1,00"
                        : btcPrice
                          ? `1 BTC = US$ ${btcPrice.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : "Buscando cotação do BTC"}
                    </span>
                    <span className="font-mono text-sm font-semibold">{cryptoLabel}</span>
                  </div>
                </div>
              )}

                    {error && (
                      <div role="alert" className="flex items-start gap-2 rounded-lg bg-[#dc2626]/10 p-3 text-sm text-[#dc2626]">
                        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        <p className="leading-relaxed">{error}</p>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className="mt-2 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#121214] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                    >
                      {submitting ? "Processando..." : method === "crypto" ? `Sacar ${cryptoLabel}` : `Sacar US$ ${amount || "0,00"}`}
                    </button>
                    </div>
                  </FormStep>
                </ol>
              </fieldset>
            </form>

            <aside className="flex flex-col gap-6 lg:pt-1">
              {bonusRollover && (
                <RolloverCard
                  title="Rollover do bônus"
                  progress={bonusRollover.progress}
                  required={bonusRollover.required}
                  note={
                    bonusRollover.cancelOnWithdrawal
                      ? "Sacar acima do disponível cancela o bônus."
                      : `Faltam US$ ${brl(bonusRollover.remaining)} em volume negociado.`
                  }
                />
              )}
              {depositRollover && (
                <RolloverCard
                  title={depositRollover.depositsCount > 1 ? "Rollover dos depósitos" : "Rollover do depósito"}
                  progress={depositRollover.rolloverProgress}
                  required={depositRollover.rolloverRequired}
                  note={`Faltam US$ ${brl(depositRollover.remaining)} em volume para liberar US$ ${brl(depositRollover.lockedAmount)}. O valor segue disponível para operar.`}
                />
              )}
              <div>
                <h2 className="text-lg font-bold">Perguntas frequentes</h2>
                <ul className="mt-4 flex flex-col gap-3 text-sm leading-relaxed">
                  <li>
                    <Link href="/help" className="hover:text-[#81858c]">
                      Como solicitar um saque
                    </Link>
                  </li>
                  <li>
                    <Link href="/help" className="hover:text-[#81858c]">
                      Qual o valor mínimo para saque
                    </Link>
                  </li>
                  <li>
                    {`Prazo de até ${withdrawalHours} horas úteis. O valor fica reservado e volta se o saque for recusado ou cancelado.`}
                  </li>
                  <li>
                    Saque ainda pendente?{" "}
                    <Link href="/suporte" className="font-medium text-[#2190ff]">
                      Autoatendimento
                    </Link>
                  </li>
                </ul>
              </div>
            </aside>
          </div>

          <WithdrawHistory onRefund={setBalance} />
        </main>
      )}
    </div>
  )
}

function FormStep({
  index,
  title,
  last,
  children,
}: {
  index: number
  title: string
  last?: boolean
  children: React.ReactNode
}) {
  return (
    <li className="flex gap-4">
      <div className="flex w-7 flex-col items-center">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f3f5f7] text-sm font-medium text-[#81858c]">
          {index}
        </span>
        {!last ? <span className="my-1 w-px flex-1 border-l border-dashed border-[#d8dbe0]" /> : null}
      </div>
      <div className={`min-w-0 flex-1 ${last ? "" : "pb-8"}`}>
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="mt-3">{children}</div>
      </div>
    </li>
  )
}

function Requirements({
  completion,
  kycOk,
  kycStatus,
}: {
  completion: ReturnType<typeof profileCompletion>
  kycOk: boolean
  kycStatus: string
}) {
  return (
    <section aria-label="Requisitos para sacar" className="mb-8 flex flex-col gap-3 rounded-xl border border-[#e6e8eb] bg-[#f7f8fa] p-4">
      <div className="flex items-center gap-2">
        <Lock className="size-4 text-[#2190ff]" aria-hidden="true" />
        <h2 className="text-sm font-semibold">Saque bloqueado</h2>
      </div>
      <ol className="flex flex-col gap-2">
        <Step
          done={completion.complete}
          title={completion.complete ? "Cadastro completo" : `Complete o cadastro (${completion.percent}%)`}
          detail={completion.complete ? undefined : `Pendente: ${completion.issues.map((i) => i.label).join(", ")}`}
          href="/profile?tab=personal"
          cta="Completar cadastro"
          icon={UserRound}
        />
        <Step
          done={kycOk}
          title={kycOk ? "Identidade verificada" : kycStatus === "pending" ? "Documentos em análise" : "Verifique sua identidade"}
          detail={kycOk ? undefined : kycStatus === "rejected" ? "Verificação recusada. Envie novos documentos." : undefined}
          href="/kyc"
          cta={kycStatus === "pending" ? "Ver status" : "Enviar documentos"}
          icon={ShieldCheck}
        />
      </ol>
    </section>
  )
}

function Step({
  done,
  title,
  detail,
  href,
  cta,
  icon: Icon,
}: {
  done: boolean
  title: string
  detail?: string
  href: string
  cta: string
  icon: typeof UserRound
}) {
  return (
    <li className="flex items-start gap-3">
      {done ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#16a34a]" aria-hidden="true" />
      ) : (
        <Icon className="mt-0.5 size-4 shrink-0 text-[#81858c]" aria-hidden="true" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className={cn("text-sm", done ? "text-[#81858c]" : "font-medium")}>{title}</p>
        {detail && <p className="text-xs leading-relaxed text-[#81858c]">{detail}</p>}
      </div>
      {!done && (
        <Link href={href} className="shrink-0 rounded bg-[#121214] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">
          {cta}
        </Link>
      )}
    </li>
  )
}

function MethodCard({
  active,
  onClick,
  title,
  subtitle,
  children,
}: {
  active: boolean
  onClick: () => void
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left transition-colors",
        active ? "border-[#2190ff] bg-[#2190ff]/10" : "border-[#e6e8eb] bg-white hover:bg-[#f7f8fa]",
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded bg-white">{children}</span>
      <span className="flex flex-col">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-xs text-[#81858c]">{subtitle}</span>
      </span>
    </button>
  )
}

function Row({ label, value, locked }: { label: string; value: string; locked?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="flex items-center gap-1 text-[#81858c]">
        {locked && <Lock className="size-3" aria-hidden="true" />}
        {label}
      </dt>
      <dd className="font-mono">{value}</dd>
    </div>
  )
}

function RolloverCard({ title, progress, required, note }: { title: string; progress: number; required: number; note: string }) {
  const pct = required > 0 ? Math.min(100, (progress / required) * 100) : 100
  return (
    <section className={cn(panel, "flex flex-col gap-2 p-4")} aria-label={title}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium">{title}</p>
        <span className="font-mono text-xs text-[#81858c]">{`${pct.toFixed(0)}%`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[#f3f5f7]">
        <div className="h-full rounded-full bg-[#121214]" style={{ width: `${pct}%` }} />
      </div>
      <p className="font-mono text-xs text-[#81858c]">{`US$ ${brl(progress)} / US$ ${brl(required)}`}</p>
      <p className="text-xs leading-relaxed text-[#81858c]">{note}</p>
    </section>
  )
}
