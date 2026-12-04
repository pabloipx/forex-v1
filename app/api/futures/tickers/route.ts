import { after, NextResponse, type NextRequest } from "next/server"
import { getAllTickers, type Ticker } from "@/lib/futures/prices"
import { ensureMarketSettings, withSpread } from "@/lib/futures/market-settings"
import { getDerivatives, type DerivativesInfo } from "@/lib/futures/derivatives"
import { sweep } from "@/lib/futures/engine"
import { tickAllRunning } from "@/lib/iagrok/engine"

export const dynamic = "force-dynamic"

const GLOBAL_SWEEP_MS = 5_000
let lastGlobalSweep = 0
let sweeping = false

// Qualquer tela aberta mantem a varredura global viva (liquidacoes, TP/SL e
// funding de TODAS as contas), limitada a uma execucao a cada 5s por instancia.
function scheduleGlobalSweep() {
  if (sweeping || Date.now() - lastGlobalSweep < GLOBAL_SWEEP_MS) return
  lastGlobalSweep = Date.now()
  sweeping = true
  after(async () => {
    try {
      await sweep()
    } catch (e) {
      console.error("[futures] varredura global falhou:", (e as Error).message)
    }
    try {
      // Robôs Grok ligados seguem operando mesmo com a página do dono fechada.
      await tickAllRunning()
    } catch (e) {
      console.error("[iagrok] varredura dos robôs falhou:", (e as Error).message)
    } finally {
      sweeping = false
    }
  })
}

export async function GET(req: NextRequest) {
  try {
    const [raw, settings] = await Promise.all([getAllTickers(), ensureMarketSettings()])
    const tickers: Record<string, Ticker> = {}
    for (const [symbol, t] of Object.entries(raw)) {
      const s = withSpread(t, settings[symbol]?.spreadBps ?? 0)
      // Com centenas de mercados, variação e volume com precisão total só pesam na resposta.
      tickers[symbol] = { ...s, changePercent: Math.round(s.changePercent * 100) / 100, volume: Math.round(s.volume) }
    }
    const disabled = Object.values(settings)
      .filter((s) => !s.enabled)
      .map((s) => s.symbol)
    const all = await getDerivatives(raw).catch(() => ({}) as Record<string, DerivativesInfo>)
    // ?d=BTCUSDT,ETHUSDT: o terminal só precisa de funding/marcação do mercado aberto e das posições.
    const focus = req.nextUrl.searchParams.get("d")
    const derivatives = focus == null
      ? all
      : Object.fromEntries(
          focus
            .split(",")
            .slice(0, 60)
            .filter((s) => all[s])
            .map((s) => [s, all[s]]),
        )
    scheduleGlobalSweep()
    return NextResponse.json({ tickers, disabled, derivatives }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ tickers: {}, disabled: [], derivatives: {} }, { status: 503 })
  }
}
