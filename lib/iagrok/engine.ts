import { z } from "zod"
import { createAdminClient } from "@/lib/supabase/server"
import { MARKETS, getMarket, quoteToUsd, roundToStep, type FuturesMarket } from "@/lib/futures/markets"
import { getAllTickers, type Ticker } from "@/lib/futures/prices"
import { getCandles } from "@/lib/futures/candles"
import { ensureMarketSettings } from "@/lib/futures/market-settings"
import { closePosition, placeOrder, setTpSl, sweep } from "@/lib/futures/engine"
import { assertCanOpen } from "@/lib/futures/user-status"
import { TradingError } from "@/lib/futures/errors"
import { GROK_PAUSED } from "@/lib/iagrok/constants"
import { cappedRobotMarginUsd, readRobotLimit } from "@/lib/iagrok/robot-limit"

export const grokSettingsSchema = z.object({
  account: z.enum(["demo", "real"]),
  marginUsd: z.number().finite().min(5).max(100_000),
  leverage: z.number().int().min(1).max(50),
  takeProfitPercent: z.number().finite().min(0.2).max(50),
  stopLossPercent: z.number().finite().min(0.2).max(50),
  maxOpen: z.number().int().min(1).max(10),
  maxTradesPerDay: z.number().int().min(1).max(200),
  universe: z.number().int().min(5).max(60),
})
export type GrokSettings = z.infer<typeof grokSettingsSchema>

export const DEFAULT_SETTINGS: GrokSettings = {
  account: "real",
  marginUsd: 20,
  leverage: 5,
  takeProfitPercent: 1.5,
  stopLossPercent: 1,
  maxOpen: 3,
  maxTradesPerDay: 20,
  universe: 30,
}

export interface GrokCandidate {
  symbol: string
  base: string
  side: "buy" | "sell" | null
  score: number
  safety: number
  price: number
  change: number
}

export interface GrokStats {
  scanned?: number
  signals?: number
  safety?: number
  focus?: string
  focusSide?: "buy" | "sell" | null
  candidates?: GrokCandidate[]
  lastScanAt?: string
  lastMessage?: string
}

/** Intervalo mínimo entre duas varreduras do mesmo robô (também serve de trava contra execução dupla). */
const TICK_MS = 20_000

// 2% de stop é 2% da margem. Com 10x o preço só precisa andar 0,2%; sem isso o stop
// era aplicado no preço e a posição podia cair 20% da margem antes de sair.
function priceFromRoe(
  side: "buy" | "sell",
  entry: number,
  percent: number,
  leverage: number,
  decimals: number,
  kind: "sl" | "tp",
) {
  const move = percent / 100 / Math.max(1, leverage)
  const up = kind === "tp" ? side === "buy" : side === "sell"
  const raw = up ? entry * (1 + move) : entry * (1 - move)
  const factor = 10 ** decimals
  return Math.round(raw * factor) / factor
}

const ema = (values: number[], n: number) => {
  const k = 2 / (n + 1)
  const out: number[] = []
  values.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1] * (1 - k)))
  return out
}

function rsi(values: number[], n = 14) {
  if (values.length <= n) return 50
  let gain = 0
  let loss = 0
  for (let i = values.length - n; i < values.length; i++) {
    const d = values[i] - values[i - 1]
    if (d > 0) gain += d
    else loss -= d
  }
  if (loss === 0) return 100
  return 100 - 100 / (1 + gain / loss)
}

/**
 * Sinal da estratégia: cruzamento da EMA 9 sobre a EMA 21 nas duas últimas velas fechadas de 5m,
 * confirmado por RSI (sem sobrecompra/sobrevenda) e pelo preço do lado certo da EMA 21.
 */
async function analyze(market: FuturesMarket, ticker: Ticker, volumeRank: number, universe: number): Promise<GrokCandidate> {
  const candles = await getCandles(market, "5m").catch(() => [])
  const closes = candles.slice(-120, -1).map((c) => c.close)
  const base: GrokCandidate = {
    symbol: market.symbol,
    base: market.base,
    side: null,
    score: 0,
    safety: 0,
    price: ticker.price,
    change: ticker.changePercent,
  }
  if (closes.length < 40) return base

  const fast = ema(closes, 9)
  const slow = ema(closes, 21)
  const last = closes.length - 1
  const crossedUp = [last, last - 1].some((i) => fast[i] > slow[i] && fast[i - 1] <= slow[i - 1])
  const crossedDown = [last, last - 1].some((i) => fast[i] < slow[i] && fast[i - 1] >= slow[i - 1])
  const r = rsi(closes)
  const price = closes[last]

  // Volatilidade média das últimas velas (amplitude relativa): muito alta = arriscado.
  const recent = candles.slice(-31, -1)
  const atrPct = recent.reduce((s, c) => s + (c.high - c.low) / c.close, 0) / Math.max(1, recent.length)
  const liquidity = 1 - volumeRank / Math.max(1, universe)
  const calm = Math.max(0, 1 - atrPct / 0.02)
  const safety = Math.round((0.6 * liquidity + 0.4 * calm) * 100) / 100

  let side: "buy" | "sell" | null = null
  if (crossedUp && r > 50 && r < 70 && price > slow[last]) side = "buy"
  else if (crossedDown && r < 50 && r > 30 && price < slow[last]) side = "sell"

  const strength = Math.abs(fast[last] - slow[last]) / price
  return { ...base, side, safety, score: side ? Math.round((strength * 1000 + safety) * 100) / 100 : 0 }
}

const db = () => createAdminClient()

export async function getBot(userId: string) {
  const { data } = await db().from("iagrok_bots").select("*").eq("user_id", userId).maybeSingle()
  const parsed = grokSettingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...(data?.settings ?? {}) })
  let settings = parsed.success ? parsed.data : DEFAULT_SETTINGS
  let running = Boolean(data?.running)
  // A iagrok não opera mais na conta demo. Um robô antigo ligado nela é desligado,
  // sem migrar as operações para a conta real por conta própria.
  if (data && settings.account === "demo") {
    settings = { ...settings, account: "real" }
    running = false
    await db()
      .from("iagrok_bots")
      .update({ running: false, settings, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
    await log(userId, true, { kind: "info", message: "A conta demo não está disponível na iagrok. O robô foi desligado." })
  }
  return {
    running,
    settings,
    stats: (data?.stats ?? {}) as GrokStats,
    startedAt: (data?.started_at as string | null) ?? null,
    lastTickAt: (data?.last_tick_at as string | null) ?? null,
  }
}

async function log(userId: string, isDemo: boolean, e: Partial<{ kind: string; symbol: string; side: string; price: number; qty: number; pnl: number; position_id: string; message: string }>) {
  await db().from("iagrok_events").insert({ user_id: userId, is_demo: isDemo, kind: e.kind ?? "info", ...e })
}

export async function saveBot(userId: string, patch: { running?: boolean; settings?: GrokSettings }) {
  const current = await getBot(userId)
  const settings = patch.settings ?? current.settings
  if (settings.account !== "real") throw new TradingError("A iagrok só opera na conta real", 400)
  const running = patch.running ?? current.running
  if (running && !current.running) {
    await assertCanOpen(userId)
    await assertRobotCanStart(userId)
  }
  const { error } = await db()
    .from("iagrok_bots")
    .upsert(
      {
        user_id: userId,
        running,
        settings,
        started_at: running && !current.running ? new Date().toISOString() : running ? current.startedAt : null,
        // Ao ligar, libera a primeira varredura na hora.
        last_tick_at: running && !current.running ? null : current.lastTickAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
  if (error) throw new TradingError("Não foi possível salvar o robô", 500)
  if (patch.running !== undefined && patch.running !== current.running) {
    await log(userId, false, {
      kind: "info",
      message: running ? "Robô ligado na conta real" : "Robô desligado",
    })
  }
  return getBot(userId)
}

/** Registra no log as posições abertas pelo robô que já foram encerradas (TP, SL, manual ou liquidação). */
export async function syncClosed(userId: string) {
  const admin = db()
  const { data: opens } = await admin
    .from("iagrok_events")
    .select("position_id, is_demo")
    .eq("user_id", userId)
    .eq("kind", "open")
    .not("position_id", "is", null)
    .gte("created_at", new Date(Date.now() - 14 * 86400_000).toISOString())
  const ids = [...new Set((opens ?? []).map((o) => o.position_id as string))]
  if (!ids.length) return { openBotSymbols: new Set<string>() }

  const [{ data: closedLogs }, { data: positions }] = await Promise.all([
    admin.from("iagrok_events").select("position_id").eq("user_id", userId).eq("kind", "close").in("position_id", ids),
    admin.from("futures_positions").select("id, symbol, side, status, exit_price, realized_pnl, close_reason, is_demo").in("id", ids),
  ])
  const logged = new Set((closedLogs ?? []).map((r) => r.position_id))
  const openBotSymbols = new Set<string>()
  for (const p of positions ?? []) {
    if (p.status === "open") {
      openBotSymbols.add(`${p.is_demo ? "d" : "r"}:${p.symbol}`)
      continue
    }
    if (logged.has(p.id)) continue
    const pnl = Number(p.realized_pnl ?? 0)
    await log(userId, p.is_demo, {
      kind: "close",
      symbol: p.symbol,
      side: p.side === "long" ? "sell" : "buy",
      price: Number(p.exit_price ?? 0),
      pnl,
      position_id: p.id,
      message:
        p.close_reason === "take_profit"
          ? "Take profit"
          : p.close_reason === "stop_loss"
            ? "Stop loss"
            : p.close_reason === "liquidation"
              ? "Liquidação"
              : "Encerrada",
    })
  }
  return { openBotSymbols }
}

async function alignRobotStops(
  userId: string,
  s: GrokSettings,
  openBotSymbols: Set<string>,
  tickers: Record<string, Ticker>,
) {
  if (!openBotSymbols.size) return
  const isDemo = s.account === "demo"
  const { data } = await db()
    .from("futures_positions")
    .select("id, symbol, side, entry_price, leverage, take_profit, stop_loss")
    .eq("user_id", userId)
    .eq("is_demo", isDemo)
    .eq("status", "open")
  for (const row of data ?? []) {
    if (!openBotSymbols.has(`${isDemo ? "d" : "r"}:${row.symbol}`)) continue
    const market = getMarket(row.symbol as string)
    const last = tickers[row.symbol as string]?.price
    if (!market || !last) continue
    const side = row.side === "long" ? "buy" : "sell"
    const entry = Number(row.entry_price)
    const lev = Math.max(1, Number(row.leverage) || s.leverage)
    const sl = priceFromRoe(side, entry, s.stopLossPercent, lev, market.priceDecimals, "sl")
    const tp = priceFromRoe(side, entry, s.takeProfitPercent, lev, market.priceDecimals, "tp")
    const hitSl = side === "buy" ? last <= sl : last >= sl
    try {
      await db()
        .from("futures_positions")
        .update({
          source: "robo",
          stop_gain_pct: s.takeProfitPercent,
          stop_loss_pct: s.stopLossPercent,
          lock_manual_close: !isDemo,
        })
        .eq("id", row.id)
        .eq("status", "open")
      if (hitSl) await closePosition(userId, row.id as string, undefined, undefined, "admin")
      else await setTpSl(userId, row.id as string, tp, sl, "system")
    } catch (e) {
      console.error("[iagrok] falha ao alinhar stop", row.id, (e as Error).message)
    }
  }
}

const usdLabel = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "USD" })

/** O número salvo no admin é o saldo mínimo em US$ para ligar o robô e o teto do que ele pode deixar aplicado. */
async function robotLimitUsd(userId: string) {
  return readRobotLimit(db(), userId)
}

async function realBalanceUsd(userId: string) {
  const { data, error } = await db().from("user_balances").select("balance_real").eq("user_id", userId).maybeSingle()
  if (error) throw new TradingError("Limite do robô: não foi possível conferir o saldo real")
  return Number(data?.balance_real ?? 0)
}

async function assertRobotCanStart(userId: string) {
  const limit = await robotLimitUsd(userId)
  if (limit == null) return
  const balance = await realBalanceUsd(userId)
  if (balance + 0.009 < limit) {
    throw new TradingError(
      `O robô não liga: a conta real tem ${usdLabel(balance)} e o limite exige pelo menos ${usdLabel(limit)}.`,
      400,
    )
  }
}

/** Margem desta entrada, limitada ao que ainda cabe no teto em US$ da conta real. */
async function marginWithinRobotLimit(userId: string, wantedUsd: number): Promise<{ margin: number; limited: boolean }> {
  const limitUsd = await robotLimitUsd(userId)
  if (limitUsd == null) return { margin: wantedUsd, limited: false }
  const { data, error } = await db()
    .from("futures_positions")
    .select("margin")
    .eq("user_id", userId)
    .eq("is_demo", false)
    .eq("status", "open")
    .eq("source", "robo")
  if (error) throw new TradingError("Limite do robô: não foi possível conferir as posições abertas")
  const used = (data ?? []).reduce((sum, row) => sum + Number(row.margin || 0), 0)
  const room = Math.round((limitUsd - used) * 100) / 100
  const margin = cappedRobotMarginUsd(wantedUsd, room)
  if (margin == null) throw new TradingError(`Limite do robô atingido (${usdLabel(limitUsd)})`)
  return { margin, limited: true }
}

/**
 * Uma rodada do robô: registra saídas, varre o mercado e, se houver sinal e as regras do cliente
 * permitirem, abre uma posição com TP/SL. A trava por last_tick_at impede duas rodadas simultâneas.
 */
export async function tick(userId: string) {
  const admin = db()
  const bot = await getBot(userId)
  if (GROK_PAUSED) {
    if (bot.running) await saveBot(userId, { running: false })
    return getBot(userId)
  }
  if (!bot.running) return bot
  if (bot.settings.account !== "real") return bot
  try {
    await assertRobotCanStart(userId)
  } catch (e) {
    await saveBot(userId, { running: false })
    await log(userId, false, { kind: "info", message: e instanceof TradingError ? e.message : "Robô desligado pelo limite" })
    return getBot(userId)
  }

  const cutoff = new Date(Date.now() - TICK_MS).toISOString()
  const { data: claimed } = await admin
    .from("iagrok_bots")
    .update({ last_tick_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("running", true)
    .or(`last_tick_at.is.null,last_tick_at.lt.${cutoff}`)
    .select("user_id")
  if (!claimed?.length) return bot

  const s = bot.settings
  const isDemo = s.account === "demo"
  const stats: GrokStats = { ...bot.stats, lastScanAt: new Date().toISOString() }

  try {
    await sweep(userId).catch((e) => console.error("[iagrok] sweep falhou:", (e as Error).message))
    const { openBotSymbols } = await syncClosed(userId)
    const [tickers, marketSettings] = await Promise.all([getAllTickers(), ensureMarketSettings()])
    await alignRobotStops(userId, s, openBotSymbols, tickers)

    const universe = MARKETS.filter((m) => m.category === "crypto" && marketSettings[m.symbol]?.enabled !== false && tickers[m.symbol]?.price > 0)
      .sort((a, b) => (tickers[b.symbol]?.volume ?? 0) - (tickers[a.symbol]?.volume ?? 0))
      .slice(0, s.universe)

    const results = await Promise.all(universe.map((m, i) => analyze(m, tickers[m.symbol], i, universe.length)))
    const signals = results.filter((r) => r.side).sort((a, b) => b.score - a.score)
    stats.scanned = (bot.stats.scanned ?? 0) + results.length
    stats.signals = (bot.stats.signals ?? 0) + signals.length
    stats.safety = results.length ? Math.round((results.reduce((sum, r) => sum + r.safety, 0) / results.length) * 100) / 100 : 0
    stats.candidates = [...signals, ...results.filter((r) => !r.side).sort((a, b) => b.safety - a.safety)].slice(0, 14)

    const openOnAccount = [...openBotSymbols].filter((k) => k.startsWith(isDemo ? "d:" : "r:")).length
    const dayStart = new Date()
    dayStart.setUTCHours(0, 0, 0, 0)
    const { count: tradesToday } = await admin
      .from("iagrok_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("kind", "open")
      .eq("is_demo", isDemo)
      .gte("created_at", dayStart.toISOString())

    const pick = signals.find((c) => !openBotSymbols.has(`${isDemo ? "d" : "r"}:${c.symbol}`))
    stats.focus = pick?.symbol ?? stats.candidates[0]?.symbol ?? stats.focus
    stats.focusSide = pick?.side ?? null

    if (!pick) {
      stats.lastMessage = signals.length ? "Sinais em ativos que já estão em posição" : "Sem sinal confirmado nesta rodada"
    } else if (openOnAccount >= s.maxOpen) {
      stats.lastMessage = `Limite de ${s.maxOpen} posições abertas do robô atingido`
    } else if ((tradesToday ?? 0) >= s.maxTradesPerDay) {
      stats.lastMessage = `Limite de ${s.maxTradesPerDay} entradas hoje atingido`
    } else {
      const market = getMarket(pick.symbol)!
      const price = tickers[pick.symbol].price
      const unitUsd = market.contractSize * price * quoteToUsd(market, price)
      const allowance = isDemo ? { margin: s.marginUsd, limited: false } : await marginWithinRobotLimit(userId, s.marginUsd)
      const marginUsd = allowance.margin
      let qty = Math.min(market.maxQty, roundToStep((marginUsd * s.leverage) / unitUsd, market.qtyStep))
      if (allowance.limited && (qty * unitUsd) / s.leverage > marginUsd + 0.01) {
        qty = Math.floor((marginUsd * s.leverage) / unitUsd / market.qtyStep) * market.qtyStep
      }
      if (allowance.limited && qty < market.minQty) throw new TradingError("Limite do robô atingido")
      const lev = Math.min(s.leverage, market.maxLeverage)
      const decimals = market.priceDecimals
      try {
        await assertCanOpen(userId)
        const result = (await placeOrder(userId, {
          account: s.account,
          symbol: pick.symbol,
          side: pick.side!,
          orderType: "market",
          qty,
          leverage: lev,
          marginMode: "isolated",
          takeProfit: priceFromRoe(pick.side!, price, s.takeProfitPercent, lev, decimals, "tp"),
          stopLoss: priceFromRoe(pick.side!, price, s.stopLossPercent, lev, decimals, "sl"),
          stopGainPercent: s.takeProfitPercent,
          stopLossPercent: s.stopLossPercent,
          source: "robo",
        })) as { position_id?: string } | undefined
        await log(userId, isDemo, {
          kind: "open",
          symbol: pick.symbol,
          side: pick.side!,
          price,
          qty,
          position_id: result?.position_id,
          message: `${pick.side === "buy" ? "Compra" : "Venda"} · score ${pick.score} · segurança ${pick.safety}`,
        })
        stats.lastMessage = `${pick.side === "buy" ? "Comprou" : "Vendeu"} ${pick.symbol}`
      } catch (e) {
        const message = e instanceof TradingError ? e.message : "Falha ao enviar a ordem"
        stats.lastMessage = message
        await log(userId, isDemo, { kind: "error", symbol: pick.symbol, message })
        // Saldo insuficiente ou conta bloqueada: sem isso o robô tentaria de novo a cada rodada.
        // O teto do robô não desliga: a folga volta quando uma posição fecha.
        if (!/Limite do robô/i.test(message) && /saldo|margem|bloquead/i.test(message)) {
          await admin.from("iagrok_bots").update({ running: false, updated_at: new Date().toISOString() }).eq("user_id", userId)
          await log(userId, isDemo, { kind: "info", message: "Robô desligado automaticamente" })
        }
      }
    }
  } catch (e) {
    stats.lastMessage = "Falha na varredura; nova tentativa na próxima rodada"
    console.error("[iagrok] tick falhou:", (e as Error).message)
  }

  await admin.from("iagrok_bots").update({ stats, updated_at: new Date().toISOString() }).eq("user_id", userId)
  return getBot(userId)
}

/** Mantém todos os robôs ligados rodando mesmo com a página do cliente fechada. */
export async function tickAllRunning(limit = 10) {
  const cutoff = new Date(Date.now() - TICK_MS).toISOString()
  const { data } = await db()
    .from("iagrok_bots")
    .select("user_id")
    .eq("running", true)
    .or(`last_tick_at.is.null,last_tick_at.lt.${cutoff}`)
    .order("last_tick_at", { ascending: true, nullsFirst: true })
    .limit(limit)
  for (const row of data ?? []) {
    await tick(row.user_id as string).catch((e) => console.error("[iagrok] robô falhou:", (e as Error).message))
  }
}

export async function listEvents(userId: string, limit = 60) {
  const { data } = await db()
    .from("iagrok_events")
    .select("id, kind, is_demo, symbol, side, price, qty, pnl, message, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit)
  return (data ?? []).map((e) => ({
    ...e,
    price: e.price == null ? null : Number(e.price),
    qty: e.qty == null ? null : Number(e.qty),
    pnl: e.pnl == null ? null : Number(e.pnl),
  }))
}

/** Resumo de desempenho do robô (só posições abertas por ele) na conta configurada. */
export async function performance(userId: string, isDemo: boolean) {
  const { data } = await db()
    .from("iagrok_events")
    .select("kind, pnl")
    .eq("user_id", userId)
    .eq("is_demo", isDemo)
    .in("kind", ["open", "close"])
    .limit(5000)
  const closes = (data ?? []).filter((e) => e.kind === "close")
  const wins = closes.filter((e) => Number(e.pnl) > 0).length
  return {
    trades: (data ?? []).filter((e) => e.kind === "open").length,
    closed: closes.length,
    wins,
    losses: closes.length - wins,
    winRate: closes.length ? Math.round((wins / closes.length) * 100) / 100 : 0,
    pnl: closes.reduce((s, e) => s + Number(e.pnl ?? 0), 0),
  }
}
