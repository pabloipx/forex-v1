"use client"

import { useEffect, useRef } from "react"
import useSWR from "swr"
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts"
import { getMarket, formatPrice } from "@/lib/futures/markets"
import type { GrokEvent } from "./types"
import { pair } from "./types"

type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number }

const C = { up: "#1f9d55", down: "#dc2626", fast: "#f59e0b", slow: "#2563eb", grid: "#eef0f4", text: "#6b7280" }

const ema = (values: number[], n: number) => {
  const k = 2 / (n + 1)
  const out: number[] = []
  values.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1] * (1 - k)))
  return out
}

export function GrokChart({ symbol, events }: { symbol: string; events: GrokEvent[] }) {
  const market = getMarket(symbol)
  const el = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<{
    candles: ISeriesApi<"Candlestick">
    fast: ISeriesApi<"Line">
    slow: ISeriesApi<"Line">
    volume: ISeriesApi<"Histogram">
    markers: ISeriesMarkersPluginApi<Time>
  } | null>(null)

  const { data } = useSWR<{ candles: Candle[] }>(
    market ? `/api/futures/candles?symbol=${symbol}&interval=5m` : null,
    (u: string) => fetch(u).then((r) => r.json()),
    { refreshInterval: 10_000, keepPreviousData: true },
  )

  useEffect(() => {
    if (!el.current) return
    const chart = createChart(el.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: C.text, fontSize: 11 },
      grid: { vertLines: { color: C.grid }, horzLines: { color: C.grid } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { mode: 1 },
    })
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: C.up,
      downColor: C.down,
      borderVisible: false,
      wickUpColor: C.up,
      wickDownColor: C.down,
    })
    const fast = chart.addSeries(LineSeries, { color: C.fast, lineWidth: 2, priceLineVisible: false, lastValueVisible: false })
    const slow = chart.addSeries(LineSeries, { color: C.slow, lineWidth: 2, priceLineVisible: false, lastValueVisible: false })
    const volume = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false })
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
    seriesRef.current = { candles, fast, slow, volume, markers: createSeriesMarkers(candles, []) }
    chartRef.current = chart
    return () => {
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
    }
  }, [])

  useEffect(() => {
    const s = seriesRef.current
    const rows = data?.candles ?? []
    if (!s || !market || !rows.length) return
    const d = market.priceDecimals
    s.candles.applyOptions({ priceFormat: { type: "price", precision: d, minMove: 10 ** -d } })
    const t = (c: Candle) => c.time as UTCTimestamp
    s.candles.setData(rows.map((c) => ({ time: t(c), open: c.open, high: c.high, low: c.low, close: c.close })))
    const closes = rows.map((c) => c.close)
    const f = ema(closes, 9)
    const sl = ema(closes, 21)
    s.fast.setData(rows.map((c, i) => ({ time: t(c), value: f[i] })))
    s.slow.setData(rows.map((c, i) => ({ time: t(c), value: sl[i] })))
    s.volume.setData(rows.map((c) => ({ time: t(c), value: c.volume, color: c.close >= c.open ? "#1f9d5533" : "#dc262633" })))

    // Entradas/saídas do robô neste ativo, na vela em que aconteceram.
    const first = rows[0].time
    const markers = events
      .filter((e) => e.symbol === symbol && (e.kind === "open" || e.kind === "close"))
      .map((e) => {
        const ts = Math.floor(Date.parse(e.created_at) / 1000)
        const time = (ts - (ts % 300)) as UTCTimestamp
        const buy = e.side === "buy"
        return {
          time,
          position: buy ? ("belowBar" as const) : ("aboveBar" as const),
          shape: buy ? ("arrowUp" as const) : ("arrowDown" as const),
          color: buy ? C.slow : C.up,
          text: e.kind === "open" ? (buy ? "BUY" : "SELL") : e.pnl != null ? `${e.pnl >= 0 ? "+" : ""}${e.pnl.toFixed(2)}` : "EXIT",
        }
      })
      .filter((m) => m.time >= first)
      .sort((a, b) => a.time - b.time)
    s.markers.setMarkers(markers)
  }, [data, events, market, symbol])

  useEffect(() => {
    chartRef.current?.timeScale().fitContent()
  }, [symbol])

  const last = data?.candles?.at(-1)
  const firstClose = data?.candles?.[0]?.close
  const change = last && firstClose ? ((last.close - firstClose) / firstClose) * 100 : 0

  return (
    <div className="flex h-full min-h-[260px] flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-3 text-xs">
        <span className="text-sm font-bold text-gk-ink">{pair(symbol)}</span>
        <span className="text-gk-muted">5m</span>
        {last && market && <span className="font-mono text-gk-ink">{formatPrice(last.close, market.priceDecimals)}</span>}
        {last && <span className={change >= 0 ? "text-gk-green" : "text-gk-red"}>{`${change >= 0 ? "+" : ""}${change.toFixed(2)}%`}</span>}
        <span className="ml-auto flex items-center gap-3 text-gk-muted">
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3 rounded bg-[#f59e0b]" aria-hidden="true" />
            EMA 9
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3 rounded bg-gk-blue" aria-hidden="true" />
            EMA 21
          </span>
        </span>
      </div>
      <div ref={el} className="min-h-0 flex-1" aria-label={`Gráfico de ${pair(symbol)}`} role="img" />
    </div>
  )
}
