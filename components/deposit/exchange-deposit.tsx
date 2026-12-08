"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import { ArrowLeft, ArrowRight, Check, ChevronDown, Copy, Files, Landmark, Loader2 } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { CRYPTO_OPTIONS, type CryptoType } from "@/lib/deposit/crypto"
import { ExchangeTopbar } from "@/components/deposit/exchange-topbar"

const BLUE = "#2190ff"
const COIN_ORDER: CryptoType[] = ["btc", "eth", "usdt", "sol"]

interface RecentDeposit {
  id: string
  amount: number
  symbol: string
  method: string
  network: string
  address: string | null
  txid: string | null
  status: string
  created_at: string
}

const jsonFetcher = (url: string) => fetch(url).then((r) => r.json())

function shorten(value: string | null, head = 6, tail = 4) {
  if (!value) return "—"
  if (value.length <= head + tail + 1) return value
  return `${value.slice(0, head)}…${value.slice(-tail)}`
}

function statusLabel(status: string) {
  if (["approved", "paid", "confirmed", "completed"].includes(status)) return "Creditado"
  if (status === "refunded") return "Estornado"
  if (status === "failed" || status === "cancelled") return "Falhou"
  return "Pendente"
}

function CoinMark({ id }: { id: CryptoType }) {
  const coin = CRYPTO_OPTIONS[id]
  return (
    <span
      aria-hidden="true"
      className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white"
      style={{ backgroundColor: coin.color }}
    >
      {coin.glyph}
    </span>
  )
}

export function ExchangeDeposit({
  fiat,
  onToggleFiat,
  pixEnabled,
  coin,
  onCoinChange,
  chain,
  onChainChange,
  amountUsd,
  onAmountUsdChange,
  amountBrl,
  minUsd,
  txHash,
  onTxHashChange,
  showAddress,
  onShowAddress,
  onHideAddress,
  onSubmitCrypto,
  cryptoLoading,
  cryptoSuccess,
  onFinish,
  error,
  refreshKey,
  fiatPanel,
}: {
  fiat: boolean
  onToggleFiat: () => void
  pixEnabled: boolean
  coin: CryptoType | null
  onCoinChange: (coin: CryptoType) => void
  chain: string | null
  onChainChange: (chain: string | null) => void
  amountUsd: string
  onAmountUsdChange: (value: string) => void
  amountBrl: string
  minUsd: number
  txHash: string
  onTxHashChange: (value: string) => void
  showAddress: boolean
  onShowAddress: () => void
  onHideAddress: () => void
  onSubmitCrypto: () => void
  cryptoLoading: boolean
  cryptoSuccess: boolean
  onFinish: () => void
  error: string | null
  refreshKey: number
  fiatPanel: ReactNode
}) {
  const router = useRouter()
  const selected = coin ? CRYPTO_OPTIONS[coin] : null
  const chains = selected ? [selected.network] : []
  const ready = Boolean(selected && chain)

  function selectCoin(id: CryptoType) {
    if (fiat) onToggleFiat()
    onCoinChange(id)
    onChainChange(null)
  }

  function selectPix() {
    if (!fiat && pixEnabled) onToggleFiat()
  }

  return (
    <div className="min-h-screen bg-white font-sans text-[#121214]">
      <ExchangeTopbar />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Voltar"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e8eb] text-[#121214] transition-colors hover:bg-[#f7f8fa]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <h1 className="text-balance text-3xl font-bold tracking-tight">Depósito</h1>
          </div>
          <button
            type="button"
            onClick={onToggleFiat}
            disabled={!pixEnabled && !fiat}
            title={pixEnabled || fiat ? undefined : "PIX indisponível no momento"}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e6e8eb] px-4 text-sm font-medium text-[#121214] transition-colors hover:bg-[#f7f8fa] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Landmark className="h-4 w-4 text-[#81858c]" aria-hidden="true" />
            {fiat ? "Depósito em cripto" : "Depósito fiduciário"}
          </button>
        </header>

        <div className="mt-5 border-t border-[#f0f1f3]" />

        <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
          <section>
              <ol className="flex flex-col">
                <Step index={1} title="Escolher uma moeda para depositar" last={false}>
                  <label className="sr-only" htmlFor="deposit-coin">
                    Moeda
                  </label>
                  <div className="relative">
                    <select
                      id="deposit-coin"
                      value={fiat ? "pix" : (coin ?? "")}
                      onChange={(e) => {
                        const next = e.target.value
                        if (next === "pix") {
                          selectPix()
                          return
                        }
                        if (!next) return
                        selectCoin(next as CryptoType)
                      }}
                      className={`h-12 w-full appearance-none rounded-lg bg-[#f3f5f7] px-4 pr-10 text-sm outline-none ${fiat || coin ? "text-[#121214]" : "text-[#81858c]"}`}
                    >
                      <option value="">Selecione</option>
                      <option value="pix" disabled={!pixEnabled}>
                        PIX
                      </option>
                      {COIN_ORDER.map((id) => CRYPTO_OPTIONS[id]).map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.symbol}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#81858c]" aria-hidden="true" />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={fiat}
                      onClick={selectPix}
                      disabled={!pixEnabled && !fiat}
                      title={pixEnabled || fiat ? undefined : "PIX indisponível no momento"}
                      className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        fiat ? "border-[#2190ff] bg-[#2190ff]/10 text-[#2190ff]" : "border-[#e6e8eb] bg-white hover:bg-[#f7f8fa]"
                      }`}
                    >
                      <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full bg-[#32BCAD] text-[9px] font-bold text-white">
                        PIX
                      </span>
                      PIX
                    </button>
                    {COIN_ORDER.map((id) => CRYPTO_OPTIONS[id]).map((option) => {
                      const active = !fiat && option.id === coin
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => selectCoin(option.id)}
                          className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors ${
                            active ? "border-[#2190ff] bg-[#2190ff]/10 text-[#2190ff]" : "border-[#e6e8eb] bg-white hover:bg-[#f7f8fa]"
                          }`}
                        >
                          <CoinMark id={option.id} />
                          {option.symbol}
                        </button>
                      )
                    })}
                  </div>
                </Step>

                <Step index={2} title="Escolha uma chain" last={false}>
                  <label className="sr-only" htmlFor="deposit-chain">
                    Chain
                  </label>
                  <div className="relative">
                    <select
                      id="deposit-chain"
                      value={fiat ? "pix" : (chain ?? "")}
                      disabled={!fiat && !selected}
                      onChange={(e) => {
                        if (e.target.value === "pix") {
                          selectPix()
                          return
                        }
                        onChainChange(e.target.value || null)
                      }}
                      className={`h-12 w-full appearance-none rounded-lg bg-[#f3f5f7] px-4 pr-10 text-sm outline-none disabled:cursor-not-allowed ${fiat || chain ? "text-[#121214]" : "text-[#81858c]"}`}
                    >
                      <option value="">Selecione uma chain</option>
                      {fiat ? <option value="pix">PIX</option> : null}
                      {chains.map((network) => (
                        <option key={network} value={network}>
                          {network}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#81858c]" aria-hidden="true" />
                  </div>
                </Step>

                <Step index={3} title="Confirmar detalhes de depósito" last>
                  {fiat ? (
                    fiatPanel
                  ) : ready && selected ? (
                    <ConfirmDetails
                      coin={selected}
                      amountUsd={amountUsd}
                      onAmountUsdChange={onAmountUsdChange}
                      amountBrl={amountBrl}
                      minUsd={minUsd}
                      txHash={txHash}
                      onTxHashChange={onTxHashChange}
                      showAddress={showAddress}
                      onShowAddress={onShowAddress}
                      onHideAddress={onHideAddress}
                      onSubmit={onSubmitCrypto}
                      loading={cryptoLoading}
                      success={cryptoSuccess}
                      onFinish={onFinish}
                      error={error}
                    />
                  ) : (
                    <p className="text-sm text-[#81858c]">Escolha a moeda e a chain para ver o endereço.</p>
                  )}
                </Step>
              </ol>
            {fiat && error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
          </section>

          <aside className="lg:pt-1">
            <h2 className="text-lg font-bold">Perguntas frequentes</h2>
            <ul className="mt-4 flex flex-col gap-3 text-sm leading-relaxed text-[#121214]">
              <li>
                <Link href="/help" className="hover:text-[#81858c]">
                  Como fazer um depósito
                </Link>
              </li>
              <li>
                <Link href="/help" className="hover:text-[#81858c]">
                  Regras de procedimento de recuperação de depósitos
                </Link>
              </li>
              <li>
                <Link href="/help" className="hover:text-[#81858c]">
                  Perguntas frequentes – Depósito em cripto
                </Link>
              </li>
              <li>
                <Link href="/help" className="hover:text-[#81858c]">
                  Como recuperar tag/memo de depósitos em falta
                </Link>
              </li>
              <li>
                Depósitos ainda a serem creditados?{" "}
                <Link href="/suporte" className="font-medium" style={{ color: BLUE }}>
                  Autoatendimento <ArrowRight className="inline h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
              <li>
                Status de depósito/saque de todas as moedas{" "}
                <Link href="/transactions" className="font-medium" style={{ color: BLUE }}>
                  Descubra <ArrowRight className="inline h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </aside>
        </div>

        <RecentDeposits refreshKey={refreshKey} />
      </main>
    </div>
  )
}

function Step({
  index,
  title,
  last,
  children,
}: {
  index: number
  title: string
  last: boolean
  children: ReactNode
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

function ConfirmDetails({
  coin,
  amountUsd,
  onAmountUsdChange,
  amountBrl,
  minUsd,
  txHash,
  onTxHashChange,
  showAddress,
  onShowAddress,
  onHideAddress,
  onSubmit,
  loading,
  success,
  onFinish,
  error,
}: {
  coin: (typeof CRYPTO_OPTIONS)[CryptoType]
  amountUsd: string
  onAmountUsdChange: (value: string) => void
  amountBrl: string
  minUsd: number
  txHash: string
  onTxHashChange: (value: string) => void
  showAddress: boolean
  onShowAddress: () => void
  onHideAddress: () => void
  onSubmit: () => void
  loading: boolean
  success: boolean
  onFinish: () => void
  error: string | null
}) {
  const [copied, setCopied] = useState(false)

  const copyWallet = async () => {
    try {
      await navigator.clipboard.writeText(coin.wallet)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (success) {
    return (
      <div className="rounded-lg bg-[#f7f8fa] px-4 py-5">
        <p className="text-sm font-semibold">Depósito enviado para análise</p>
        <p className="mt-1 text-sm leading-relaxed text-[#81858c]">
          Recebemos US$ {amountUsd} em {coin.symbol}. O saldo entra depois da confirmação na rede {coin.network}.
        </p>
        <button type="button" onClick={onFinish} className="mt-4 h-10 rounded-lg bg-[#121214] px-4 text-sm font-semibold text-white">
          Voltar ao trade
        </button>
      </div>
    )
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor="crypto-amount" className="text-sm text-[#81858c]">
            Valor em USD
          </label>
          <span className="text-xs text-[#81858c]">{`Mín. US$ ${minUsd}`}</span>
        </div>
        <input
          id="crypto-amount"
          type="number"
          inputMode="decimal"
          min={minUsd}
          step="1"
          value={amountUsd}
          onChange={(e) => onAmountUsdChange(e.target.value)}
          placeholder={String(minUsd)}
          className="h-12 w-full rounded-lg bg-[#f3f5f7] px-4 text-sm outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <p className="mt-2 text-xs text-[#81858c]">Equivalente aproximado: R$ {amountBrl}</p>
      </div>

      {!showAddress ? (
        <button
          type="button"
          onClick={onShowAddress}
          disabled={Number(amountUsd) < minUsd}
          className="h-11 w-fit rounded-lg bg-[#121214] px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          Gerar endereço {coin.symbol}
        </button>
      ) : (
        <div className="flex flex-col gap-4 rounded-lg bg-[#f7f8fa] p-4">
          <div className="flex justify-center rounded-lg bg-white p-4">
            <QRCodeSVG value={coin.wallet} size={168} level="H" />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-[#81858c]">
              <span>Endereço · {coin.network}</span>
              <button type="button" onClick={copyWallet} className="inline-flex items-center gap-1 font-medium text-[#121214]">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copiado" : "Copiar"}
              </button>
            </div>
            <code className="block break-all font-mono text-xs leading-relaxed">{coin.wallet}</code>
          </div>
          <p className="text-xs leading-relaxed text-[#81858c]">
            Envie apenas {coin.symbol} nesta rede. Outra moeda ou outra chain não é creditada.
          </p>
          <label htmlFor="crypto-tx" className="text-sm text-[#81858c]">
            Hash da transação
          </label>
          <input
            id="crypto-tx"
            value={txHash}
            onChange={(e) => onTxHashChange(e.target.value)}
            placeholder="Cole o TXID depois de enviar"
            className="h-12 w-full rounded-lg bg-white px-4 font-mono text-sm outline-none"
          />
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onSubmit}
              disabled={loading || !txHash.trim()}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#121214] px-5 text-sm font-semibold text-white disabled:opacity-40"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirmar depósito
            </button>
            <button type="button" onClick={onHideAddress} className="h-11 px-2 text-sm text-[#81858c]">
              Alterar valor
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function RecentDeposits({ refreshKey }: { refreshKey: number }) {
  const { data } = useSWR<{ deposits: RecentDeposit[] }>(
    `/api/deposits/recent?r=${refreshKey}`,
    jsonFetcher,
    { revalidateOnFocus: false },
  )
  const rows = data?.deposits ?? []

  return (
    <section className="mt-16">
      <h2 className="text-2xl font-bold tracking-tight">Depósitos recentes</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="bg-[#f5f7fa] text-xs text-[#81858c]">
              {["Moeda", "Tipo de chain", "Qtd", "Endereço", "Txid", "Status", "Data e Hora", "Ação"].map((label) => (
                <th key={label} className="px-4 py-3 font-medium">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          {rows.length > 0 ? (
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-[#f0f1f3]">
                  <td className="px-4 py-3 font-medium">{row.symbol}</td>
                  <td className="px-4 py-3 text-[#81858c]">{row.network}</td>
                  <td className="px-4 py-3 tabular-nums">{Number(row.amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#81858c]">{shorten(row.address)}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#81858c]">{shorten(row.txid, 8, 6)}</td>
                  <td className="px-4 py-3">{statusLabel(row.status)}</td>
                  <td className="px-4 py-3 text-[#81858c]">
                    {new Date(row.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </td>
                  <td className="px-4 py-3">
                    {row.txid ? (
                      <button
                        type="button"
                        className="text-xs font-medium"
                        style={{ color: BLUE }}
                        onClick={() => navigator.clipboard.writeText(row.txid || "")}
                      >
                        Copiar Txid
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          ) : null}
        </table>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-14 text-center">
          <Files className="h-16 w-16 text-[#d5d8de]" strokeWidth={1.25} aria-hidden="true" />
          <p className="mt-3 text-sm text-[#81858c]">Nenhum registro encontrado</p>
        </div>
      ) : null}

      <Link href="/help" className="mt-2 inline-flex items-center gap-1 text-sm font-medium" style={{ color: BLUE }}>
        Saiba mais
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  )
}
