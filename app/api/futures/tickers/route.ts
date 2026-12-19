import { NextResponse, type NextRequest } from "next/server"
import { getAllTickers, type Ticker } from "@/lib/futures/prices"
import { ensureMarketSettings, withSpread } from "@/lib/futures/market-settings"
import { getDerivatives, type DerivativesInfo } from "@/lib/futures/derivatives"

export const dynamic = "force-dynamic"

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
    return NextResponse.json({ tickers, disabled, derivatives }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ tickers: {}, disabled: [], derivatives: {} }, { status: 503 })
  }
}
