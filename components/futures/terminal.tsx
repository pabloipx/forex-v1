"use client"

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Maximize2, Minimize2 } from "lucide-react"
import { flushSync } from "react-dom"
import { TERM_THEME_COOKIE, type TermTheme } from "@/lib/futures/term-theme"
import { useRouter } from "next/navigation"
import { Toaster, toast } from "sonner"
import { MARKET_MAP, quoteToUsd, roundToStep, unrealizedPnl } from "@/lib/futures/markets"
import type { AccountMode, FuturesState } from "@/lib/futures/types"
import type { AutoTradeSettings, AutoTradeSignal, AutoTradeStatus } from "@/lib/futures/auto-trading"
import { priceFromResultPercent } from "@/lib/futures/robot-guard"
import { futuresApi, useFuturesState, useTickerFeed, useTradingPrefs } from "@/hooks/use-futures"
import { useMarketFeed } from "@/hooks/use-market-feed"
import { useTradeNotifications } from "@/hooks/use-trade-notifications"
import { cn } from "@/lib/utils"
import { DepthChart } from "./depth-chart"
import { TopNav } from "./top-nav"
import { TickerBar } from "./ticker-bar"
import { PriceChart } from "./price-chart"
import { OrderBookPanel } from "./order-book"
import { OrderPanel } from "./order-panel"
import { AccountTables } from "./account-tables"
import { RotateDevice } from "./rotate-device"
import { GrokAutopilot } from "@/components/iagrok/grok-autopilot"
import { TraderNotice } from "./trader-notice"

type ChartView = "candles" | "depth"

interface AutoBotSession {
  settings: AutoTradeSettings
  startedAt: number
  dayKey: string
  baseEquity: number
  tradesToday: number
  lastEvent?: string
}

const currentDayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function accountEquity(
  state: FuturesState | undefined,
  tickers: ReturnType<typeof useTickerFeed>["tickers"],
  derivs: ReturnType<typeof useTickerFeed>["derivs"],
) {
  if (!state) return 0
  const positionEquity = state.positions.reduce((sum, p) => {
    const market = MARKET_MAP[p.symbol]
    if (!market) return sum + p.margin
    const mark = derivs[p.symbol]?.markPrice ?? tickers[p.symbol]?.price ?? p.entry_price
    return sum + p.margin + unrealizedPnl(market, p.side, p.qty, p.entry_price, mark)
  }, 0)
  const reservedOrders = state.openOrders.reduce((sum, order) => sum + order.reserved_margin, 0)
  return state.balance + positionEquity + reservedOrders
}

function ChartViewToggle({ value, onChange }: { value: ChartView; onChange: (v: ChartView) => void }) {
  const options: [ChartView, string][] = [
    ["candles", "Gráfico"],
    ["depth", "Profundidade"],
  ]
  return (
    <div role="tablist" aria-label="Visualização" className="flex h-10 items-stretch gap-4">
      {options.map(([k, label]) => (
        <button
          key={k}
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={cn(
            "relative shrink-0 text-sm transition-colors",
            value === k
              ? "font-semibold text-term-text after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-term-accent"
              : "text-term-muted hover:text-term-text",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function FuturesTerminal({ symbol, initialTheme }: { symbol: string; initialTheme: TermTheme }) {
  const router = useRouter()
  const market = MARKET_MAP[symbol]
  const rootRef = useRef<HTMLDivElement>(null)
  const [theme, setTheme] = useState<TermTheme>(initialTheme)
  const [account, setAccount] = useState<AccountMode>("demo")
  const [limitPrice, setLimitPrice] = useState("")
  const [chartView, setChartView] = useState<ChartView>("candles")
  const [expanded, setExpanded] = useState(false)
  const [autoBot, setAutoBot] = useState<AutoBotSession | null>(null)
  const autoBotRef = useRef<AutoBotSession | null>(null)
  const processedSignalRef = useRef("")
  const autoInFlightRef = useRef(false)
  autoBotRef.current = autoBot

  const toggleTheme = useCallback(() => {
    const next: TermTheme = theme === "light" ? "dark" : "light"
    const root = rootRef.current
    document.cookie = `${TERM_THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`

    // Aplica tudo de uma vez (CSS + canvas) com as transições por elemento desligadas;
    // a suavidade vem de um único crossfade da página inteira (View Transitions).
    const apply = () => {
      root?.classList.add("term-switching")
      flushSync(() => setTheme(next))
    }
    const done = () => requestAnimationFrame(() => root?.classList.remove("term-switching"))
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!document.startViewTransition || reduceMotion) {
      apply()
      done()
      return
    }
    const transition = document.startViewTransition(apply)
    transition.finished.finally(done)
  }, [theme])

  // Popovers/menus are portaled to <body>, outside the themed root, so mirror the class there.
  useLayoutEffect(() => {
    const cls = theme === "light" ? "term-light" : "term-dark"
    document.body.classList.add(cls)
    return () => document.body.classList.remove(cls)
  }, [theme])

  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [expanded])

  const ExpandIcon = expanded ? Minimize2 : Maximize2
  const expandButton = (
    <button
      type="button"
      title={expanded ? "Restaurar layout" : "Expandir gráfico"}
      aria-label={expanded ? "Restaurar layout" : "Expandir gráfico"}
      aria-pressed={expanded}
      onClick={() => setExpanded((v) => !v)}
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded transition-colors hover:bg-term-line/60",
        expanded ? "text-term-accent" : "text-term-muted hover:text-term-text",
      )}
    >
      <ExpandIcon className="size-4" strokeWidth={1.5} aria-hidden="true" />
    </button>
  )

  const { state, refresh } = useFuturesState(account)
  const focusSymbols = useMemo(() => [symbol, ...(state?.positions.map((p) => p.symbol) ?? [])], [symbol, state?.positions])
  const { tickers, derivs } = useTickerFeed(focusSymbols)
  useTradeNotifications(state, derivs)

  const stopAutoBot = useCallback((message?: string) => {
    if (!autoBotRef.current) return
    autoBotRef.current = null
    setAutoBot(null)
    if (message) toast(message)
  }, [])

  const dragLine = async (positionId: string, kind: "tp" | "sl", price: number) => {
    const pos = state?.positions.find((p) => p.id === positionId)
    if (!pos) return
    const takeProfit = kind === "tp" ? price : (pos.take_profit ?? null)
    const stopLoss = kind === "sl" ? price : (pos.stop_loss ?? null)
    try {
      await futuresApi.setTpSl(positionId, takeProfit, stopLoss)
      toast.success(`${kind === "tp" ? "Take profit" : "Stop loss"} movido para ${price}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível mover a linha")
    } finally {
      refresh()
    }
  }

  const prefs = useTradingPrefs(!!state?.authenticated)
  const [prefsApplied, setPrefsApplied] = useState(false)
  if (prefs && !prefsApplied) {
    setPrefsApplied(true)
    setAccount(prefs.defaultAccount)
  }

  const feed = useMarketFeed(market, tickers[symbol])
  const ticker = feed.ticker ?? tickers[symbol] ?? null
  const last = feed.last ?? ticker?.price ?? null
  const equity = accountEquity(state, tickers, derivs)
  const dailyPnlPercent = autoBot && autoBot.baseEquity > 0 ? ((equity - autoBot.baseEquity) / autoBot.baseEquity) * 100 : 0
  const autoBotStatus: AutoTradeStatus | null = autoBot
    ? { settings: autoBot.settings, tradesToday: autoBot.tradesToday, dailyPnlPercent, lastEvent: autoBot.lastEvent }
    : null

  const startAutoBot = async (settings: AutoTradeSettings) => {
    if (!state?.authenticated) throw new Error("Entre na sua conta antes de ativar o bot")
    if (settings.account !== account || settings.symbol !== symbol) throw new Error("A conta ou o ativo mudou. Abra o pop-up novamente")
    if (settings.marginUsd * (1 + settings.leverage * 0.001) > state.balance) {
      throw new Error("A margem e a reserva de taxas excedem o saldo disponível")
    }
    if (equity <= 0) throw new Error("Não foi possível calcular o patrimônio da conta")
    const current = autoBotRef.current
    const session: AutoBotSession = current && current.settings.account === settings.account && current.settings.symbol === settings.symbol
      ? { ...current, settings }
      : {
          settings,
          startedAt: Date.now(),
          dayKey: currentDayKey(),
          baseEquity: equity,
          tradesToday: 0,
          lastEvent: "Aguardando sinal CALL/PUT confirmado no fechamento da vela",
        }
    processedSignalRef.current = ""
    autoBotRef.current = session
    setAutoBot(session)
    toast.success(`Automação iniciada na conta ${account === "demo" ? "Demo" : "Real"}`)
  }

  const logAutoEvent = useCallback((message: string) => {
    const current = autoBotRef.current
    if (!current || current.lastEvent === message) return
    const next = { ...current, lastEvent: message }
    autoBotRef.current = next
    setAutoBot(next)
  }, [])

  const handleAutoSignal = useCallback(async (signal: AutoTradeSignal) => {
    let session = autoBotRef.current
    if (!session || autoInFlightRef.current) return
    if (signal.timeframe !== session.settings.timeframe) return
    // Uma entrada por vela fechada e direção.
    const candleKey = `${signal.time}:${signal.side}`
    if (processedSignalRef.current === candleKey) return
    if (session.settings.account !== account || session.settings.symbol !== symbol) {
      stopAutoBot("Automação parada porque a conta ou o ativo mudou")
      return
    }
    if (!state?.authenticated || !market || !last || !Number.isFinite(signal.price) || signal.price <= 0) return

    const day = currentDayKey()
    if (session.dayKey !== day) {
      session = { ...session, dayKey: day, baseEquity: equity, tradesToday: 0 }
      autoBotRef.current = session
      setAutoBot(session)
    }

    const sideLabel = signal.side === "buy" ? "CALL" : "PUT"
    if (state.positions.some((p) => p.symbol === session.settings.symbol) || state.openOrders.some((o) => o.symbol === session.settings.symbol)) {
      logAutoEvent(`Sinal ${sideLabel} confirmado · aguardando a posição atual fechar (SL/TP)`)
      return
    }

    const pnlPct = session.baseEquity > 0 ? ((equity - session.baseEquity) / session.baseEquity) * 100 : 0
    if (pnlPct >= session.settings.dailyTargetPercent) {
      stopAutoBot(`Meta diária de ${session.settings.dailyTargetPercent}% atingida. Novas entradas paradas.`)
      return
    }
    if (pnlPct <= -session.settings.dailyLossPercent) {
      stopAutoBot(`Limite de perda diária de ${session.settings.dailyLossPercent}% atingido. Novas entradas paradas.`)
      return
    }
    if (session.tradesToday >= session.settings.maxTradesPerDay) {
      stopAutoBot("Limite de entradas diárias atingido. Automação parada.")
      return
    }

    const livePrice = last
    if (Math.abs(livePrice - signal.price) / signal.price > 0.01) {
      processedSignalRef.current = candleKey
      logAutoEvent(`Sinal ${sideLabel} ignorado: preço se afastou mais de 1% do fechamento da vela`)
      return
    }

    const unitUsd = market.contractSize * livePrice * quoteToUsd(market, livePrice)
    // Margens pequenas podem render menos que o lote mínimo (ex.: US$ 25 × 2x em BTC); usa o mínimo do mercado.
    const qty = Math.min(
      market.maxQty,
      Math.max(market.minQty, roundToStep((session.settings.marginUsd * session.settings.leverage) / unitUsd, market.qtyStep)),
    )
    const requiredMargin = (qty * unitUsd) / session.settings.leverage
    if (requiredMargin * (1 + session.settings.leverage * 0.001) > state.balance) {
      stopAutoBot(
        `Saldo insuficiente: o lote mínimo de ${market.symbol} exige cerca de US$ ${requiredMargin.toFixed(2)} de margem com ${session.settings.leverage}x`,
      )
      return
    }

    const takeProfit = priceFromResultPercent(signal.side, livePrice, session.settings.takeProfitPercent, session.settings.leverage, market.priceDecimals, "tp")
    const stopLoss = priceFromResultPercent(signal.side, livePrice, session.settings.stopLossPercent, session.settings.leverage, market.priceDecimals, "sl")

    autoInFlightRef.current = true
    processedSignalRef.current = candleKey
    try {
      await futuresApi.placeOrder({
        account,
        symbol: session.settings.symbol,
        side: signal.side,
        orderType: "market",
        qty,
        leverage: session.settings.leverage,
        marginMode: "isolated",
        takeProfit,
        stopLoss,
        stopGainPercent: session.settings.takeProfitPercent,
        stopLossPercent: session.settings.stopLossPercent,
        source: "robo",
      })
      const time = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
      const updated = {
        ...session,
        tradesToday: session.tradesToday + 1,
        lastEvent: `${time} · ${sideLabel} executado (${qty} ${market.qtyUnit}, margem ~US$ ${requiredMargin.toFixed(2)}) · SL ${stopLoss} · TP ${takeProfit}`,
      }
      toast.success(`${signal.side === "buy" ? "CALL / compra" : "PUT / venda"} executado em ${market.symbol} com SL/TP configurados`)
      if (updated.tradesToday >= session.settings.maxTradesPerDay) {
        autoBotRef.current = null
        setAutoBot(null)
        toast("Limite diário de entradas atingido. Novas operações foram paradas.")
      } else {
        autoBotRef.current = updated
        setAutoBot(updated)
      }
      refresh()
    } catch (e) {
      const message = (e as Error).message
      toast.error(`Automação: ${message}`)
      logAutoEvent(`Falha ao enviar ${sideLabel}: ${message}`)
    } finally {
      autoInFlightRef.current = false
    }
  }, [account, symbol, state, market, last, equity, stopAutoBot, refresh, logAutoEvent])

  useEffect(() => {
    if (!autoBot) return
    if (autoBot.settings.account !== account || autoBot.settings.symbol !== symbol) {
      stopAutoBot("Automação parada: a conta ou o ativo mudou")
      return
    }
    if (!state?.authenticated) {
      stopAutoBot("Automação parada: sessão encerrada")
      return
    }
    const day = currentDayKey()
    if (autoBot.dayKey !== day) {
      const reset = { ...autoBot, dayKey: day, baseEquity: equity, tradesToday: 0, startedAt: Date.now() }
      autoBotRef.current = reset
      setAutoBot(reset)
      return
    }
    const pnl = autoBot.baseEquity > 0 ? ((equity - autoBot.baseEquity) / autoBot.baseEquity) * 100 : 0
    if (pnl >= autoBot.settings.dailyTargetPercent) {
      stopAutoBot(`Meta diária de ${autoBot.settings.dailyTargetPercent}% atingida. Novas entradas paradas.`)
    } else if (pnl <= -autoBot.settings.dailyLossPercent) {
      stopAutoBot(`Limite de perda diária de ${autoBot.settings.dailyLossPercent}% atingido. Novas entradas paradas.`)
    }
  }, [autoBot, account, symbol, state?.authenticated, equity, stopAutoBot])

  const changeAccount = (next: AccountMode) => {
    if (next !== account && autoBotRef.current) stopAutoBot("Automação parada ao trocar de conta")
    setAccount(next)
  }

  const selectMarket = (s: string) => {
    if (s !== symbol && autoBotRef.current) stopAutoBot("Automação parada ao trocar de ativo")
    setLimitPrice("")
    router.replace(`/futures?symbol=${s}`, { scroll: false })
  }

  const handleIntervalChange = (next: string) => {
    const active = autoBotRef.current
    if (active && next !== active.settings.timeframe) stopAutoBot("Automação parada porque o período do gráfico mudou")
  }

  const changeChartView = (next: ChartView) => {
    if (next === "depth" && autoBotRef.current) stopAutoBot("Automação parada ao sair do gráfico de candles")
    setChartView(next)
  }

  return (
    <div
      ref={rootRef}
      className={cn(
        "term-root flex min-h-dvh flex-col bg-term-bg text-term-text lg:h-dvh phone:h-dvh phone:min-h-0 phone:overflow-hidden",
        theme === "light" ? "term-light" : "term-dark",
      )}
    >
      <RotateDevice />
      <TraderNotice />
      <TopNav
        theme={theme}
        onToggleTheme={toggleTheme}
        account={account}
        onAccountChange={changeAccount}
        authenticated={!!state?.authenticated}
        email={state?.email}
        balances={state?.balances ?? { real: 0, demo: 0 }}
      />
      <main className="flex min-h-0 flex-1 flex-col gap-px bg-term-bg lg:flex-row phone:flex-row phone-portrait:hidden">
        <div className="flex min-w-0 flex-1 flex-col gap-px phone:overflow-y-auto">
          <div className="flex min-h-0 flex-1 flex-col gap-px phone:h-[calc(100dvh-3rem)] phone:flex-none">
            <TickerBar market={market} ticker={ticker} last={last} tickers={tickers} deriv={derivs[symbol]} onSelect={selectMarket} />
            <div className="flex min-h-0 flex-1 flex-col gap-px md:flex-row phone:flex-row">
              <div
                className={cn(
                  "flex min-w-0 flex-1 flex-col bg-term-panel md:h-auto phone:h-auto",
                  expanded ? "h-[calc(100dvh-7rem)]" : "h-[420px]",
                )}
              >
                {chartView === "candles" ? (
                  <PriceChart
                    market={market}
                    theme={theme}
                    last={last}
                    positions={state?.positions ?? []}
                    openOrders={state?.openOrders ?? []}
                    fills={state?.fills ?? []}
                    onLineDrag={dragLine}
                    toolbarExtra={<ChartViewToggle value={chartView} onChange={changeChartView} />}
                    toolbarEnd={expandButton}
                    account={account}
                    availableBalance={state?.balance ?? 0}
                    authenticated={!!state?.authenticated}
                    autoBotActive={!!autoBot}
                    autoBotStatus={autoBotStatus}
                    onStartAuto={startAutoBot}
                    onAutoSignal={handleAutoSignal}
                    onStopAuto={() => stopAutoBot("Automação parada pelo usuário")}
                    onIntervalChange={handleIntervalChange}
                  />
                ) : (
                  <>
                    <div className="flex h-10 shrink-0 items-center justify-between border-b border-term-line px-3">
                      <ChartViewToggle value={chartView} onChange={changeChartView} />
                      {expandButton}
                    </div>
                    <div className="min-h-0 flex-1">
                      <DepthChart market={market} feed={feed} />
                    </div>
                  </>
                )}
              </div>
              <div className={cn("h-[560px] shrink-0 md:h-auto md:w-72 phone:h-auto phone:w-52", expanded && "hidden")}>
                <OrderBookPanel market={market} feed={feed} onPriceClick={(p) => setLimitPrice(p.toFixed(market.priceDecimals))} />
              </div>
            </div>
          </div>
          <div className={cn("h-64 shrink-0 phone:h-56", expanded && "hidden")}>
            <AccountTables
              state={state}
              account={account}
              marks={tickers}
              derivs={derivs}
              liveSymbol={symbol}
              livePrice={last}
              onChanged={() => refresh()}
            />
          </div>
        </div>
        <aside className="flex shrink-0 flex-col gap-px lg:w-80 lg:overflow-y-auto phone:w-64 phone:overflow-y-auto">
          <OrderPanel
            key={`${symbol}-${account}-${prefs?.defaultLeverage ?? 0}-${prefs?.defaultMarginMode ?? ""}`}
            prefs={prefs}
            market={market}
            account={account}
            balance={state?.balance ?? 0}
            authenticated={!!state?.authenticated}
            configured={state?.configured ?? true}
            lastPrice={last}
            price={limitPrice}
            onPriceChange={setLimitPrice}
            onSubmitted={() => refresh()}
          />
        </aside>
      </main>
      <GrokAutopilot enabled={!!state?.authenticated} rootRef={rootRef} />
      <Toaster theme={theme} position="top-center" richColors />
    </div>
  )
}
