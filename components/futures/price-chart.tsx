"use client"

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import useSWR from "swr"
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  createSeriesMarkers,
  createTextWatermark,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type UTCTimestamp,
  type Time,
} from "lightweight-charts"
import {
  ArrowRightToLine,
  Camera,
  ChartCandlestick,
  ChartColumn,
  ChartLine,
  Code,
  Square,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { formatPrice, type FuturesMarket } from "@/lib/futures/markets"
import { INTERVALS, INTERVAL_SECONDS, type Candle, type ChartInterval } from "@/lib/futures/chart-intervals"
import type { Fill, Order, Position, AccountMode } from "@/lib/futures/types"
import type { AutoTradeSettings, AutoTradeSignal, AutoTradeStatus } from "@/lib/futures/auto-trading"
import { CHART_THEMES, type ChartTheme, type TermTheme } from "@/lib/futures/term-theme"

function chartLayoutOptions(t: ChartTheme) {
  return {
    layout: { background: { type: ColorType.Solid, color: t.bg }, textColor: t.text },
    grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
    crosshair: {
      vertLine: { color: t.crosshair, labelBackgroundColor: t.crosshairLabel },
      horzLine: { color: t.crosshair, labelBackgroundColor: t.crosshairLabel },
    },
    rightPriceScale: { borderColor: t.border },
    timeScale: { borderColor: t.border },
  }
}
import { DrawingLayer, DrawingToolbar, useDrawingState } from "./chart-drawings"
import { useChartScripts } from "@/hooks/use-chart-scripts"
import { ScriptEditor } from "./script-editor"
import { useScriptOverlay } from "./use-script-overlay"
import { isTraderSignalPro } from "@/lib/futures/script-runtime"
import { ChartDisplayMenu, DEFAULT_DISPLAY_SETTINGS, type ChartDisplaySettings } from "./chart-display-menu"

const COLORS = {
  up: "#20b26c",
  down: "#ef454a",
  accent: "#2190ff",
  liq: "#ff9800",
}

const INTERVAL_LABEL: Record<ChartInterval, string> = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1h", "4h": "4h", "1d": "1D" }

const DAY = 86_400
const RANGES: [string, number][] = [
  ["1D", DAY],
  ["5D", 5 * DAY],
  ["1M", 30 * DAY],
  ["3M", 90 * DAY],
  ["6M", 180 * DAY],
  ["1Y", 365 * DAY],
]

type ChartStyle = "candles" | "line"

interface PriceChartProps {
  market: FuturesMarket
  theme: TermTheme
  last: number | null
  positions: Position[]
  openOrders: Order[]
  fills?: Fill[]
  onLineDrag?: (positionId: string, kind: "tp" | "sl", price: number) => void
  toolbarExtra?: React.ReactNode
  toolbarEnd?: React.ReactNode
  account: AccountMode
  availableBalance: number
  authenticated: boolean
  autoBotActive: boolean
  autoBotStatus: AutoTradeStatus | null
  onStartAuto: (settings: AutoTradeSettings) => Promise<void>
  onAutoSignal: (signal: AutoTradeSignal) => void
  onStopAuto: () => void
  onIntervalChange: (interval: ChartInterval) => void
}

interface LineSpec {
  price: number
  color: string
  title: string
  dashed: boolean
  drag?: { positionId: string; kind: "tp" | "sl" }
}

const DRAG_HIT_PX = 6
const NO_FILLS: Fill[] = []

const fetcher = async (url: string) => {
  const res = await fetch(url)
  const json = await res.json()
  if (!res.ok) throw new Error(json.error ?? "Erro ao carregar histórico")
  return json.candles as Candle[]
}

function PriceChartImpl({
  market,
  theme,
  last,
  positions,
  openOrders,
  fills = NO_FILLS,
  onLineDrag,
  toolbarExtra,
  toolbarEnd,
  account,
  availableBalance,
  authenticated,
  autoBotActive,
  autoBotStatus,
  onStartAuto,
  onAutoSignal,
  onStopAuto,
  onIntervalChange,
}: PriceChartProps) {
  const palette = CHART_THEMES[theme]
  const paletteRef = useRef(palette)
  paletteRef.current = palette
  const [interval, setIntervalValue] = useState<ChartInterval>("15m")
  const [style, setStyle] = useState<ChartStyle>("candles")
  const [showVolume, setShowVolume] = useState(true)
  const [showLines, setShowLines] = useState(true)
  const [displaySettings, setDisplaySettings] = useState<ChartDisplaySettings>(DEFAULT_DISPLAY_SETTINGS)

  const containerRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLSpanElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleRef = useRef<ISeriesApi<"Candlestick"> | null>(null)
  const lineRef = useRef<ISeriesApi<"Line"> | null>(null)
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null)
  const lastCandleRef = useRef<Candle | null>(null)
  const hoverRef = useRef(false)
  const priceLinesRef = useRef<IPriceLine[]>([])
  const lineSpecsRef = useRef<LineSpec[]>([])
  const onLineDragRef = useRef(onLineDrag)
  onLineDragRef.current = onLineDrag
  const watermarkRef = useRef<ReturnType<typeof createTextWatermark<Time>> | null>(null)
  const pendingPriceRef = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)
  const decimalsRef = useRef(market.priceDecimals)
  const intervalRef = useRef(interval)
  const loadedKeyRef = useRef<string | null>(null)
  const barsRef = useRef<Candle[]>([])
  const styleRef = useRef(style)
  const [chartApi, setChartApi] = useState<IChartApi | null>(null)
  const drawing = useDrawingState(market.symbol)

  decimalsRef.current = market.priceDecimals
  intervalRef.current = interval
  styleRef.current = style

  const getSeries = useCallback(
    () => (styleRef.current === "candles" ? candleRef.current : lineRef.current) as ISeriesApi<"Candlestick" | "Line"> | null,
    [],
  )

  const key = `/api/futures/candles?symbol=${market.symbol}&interval=${interval}`
  // Ressincroniza o historico real periodicamente; entre um refresh e outro o motor atualiza a ultima vela.
  const { data: candles, error, isLoading } = useSWR(key, fetcher, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
    dedupingInterval: 30_000,
    refreshInterval: 60_000,
    keepPreviousData: true,
  })

  const [editorOpen, setEditorOpen] = useState(false)
  const scriptStore = useChartScripts()
  const getMain = useCallback(() => candleRef.current, [])
  const [panelOpen, setPanelOpen] = useState(true)
  const [autoPanelExpanded, setAutoPanelExpanded] = useState(false)
  const { errors: scriptErrors, panels: scriptPanels } = useScriptOverlay({
    chart: chartApi,
    getMain,
    barsRef,
    scripts: scriptStore.scripts,
    dataVersion: candles,
    decimals: market.priceDecimals,
    timeframe: interval,
    onSignal: onAutoSignal,
  })
  const activeScripts = scriptStore.scripts.filter((s) => s.enabled)

  useEffect(() => {
    if (autoBotActive && !activeScripts.some((s) => isTraderSignalPro(s.code))) {
      onStopAuto()
    }
  }, [autoBotActive, activeScripts, onStopAuto])

  const renderLegend = (c: Candle | null) => {
    const el = legendRef.current
    if (!el) return
    if (!c) {
      el.textContent = ""
      return
    }
    const d = decimalsRef.current
    const color = c.close >= c.open ? COLORS.up : COLORS.down
    const change = c.open ? ((c.close - c.open) / c.open) * 100 : 0
    const delta = c.close - c.open
    const parts: [string, string][] = [
      ["Abr", formatPrice(c.open, d)],
      ["Máx.", formatPrice(c.high, d)],
      ["Mín.", formatPrice(c.low, d)],
      ["Fch", formatPrice(c.close, d)],
    ]
    el.replaceChildren(
      ...parts.flatMap(([label, value]) => {
        const l = document.createElement("span")
        l.style.color = paletteRef.current.text
        l.textContent = `${label} `
        const v = document.createElement("span")
        v.style.color = color
        v.textContent = `${value}  `
        return [l, v]
      }),
      Object.assign(document.createElement("span"), {
        textContent: `${delta >= 0 ? "+" : ""}${formatPrice(delta, d)} (${change >= 0 ? "+" : ""}${change.toFixed(2)}%)`,
        style: `color:${color}`,
      }),
    )
  }

  // Cria o grafico uma unica vez; trocar de mercado/intervalo so troca os dados.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const t = paletteRef.current
    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: t.bg },
        textColor: t.text,
        fontSize: 11,
        // Canvas text needs the real family name; next/font exposes it on <body>.
        fontFamily: `${getComputedStyle(document.body).fontFamily}, -apple-system, BlinkMacSystemFont, sans-serif`,
        attributionLogo: false,
      },
      grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: t.crosshair, width: 1, style: LineStyle.LargeDashed, labelBackgroundColor: t.crosshairLabel },
        horzLine: { color: t.crosshair, width: 1, style: LineStyle.LargeDashed, labelBackgroundColor: t.crosshairLabel },
      },
      rightPriceScale: { borderColor: t.border, scaleMargins: { top: 0.1, bottom: 0.2 } },
      timeScale: { borderColor: t.border, timeVisible: true, secondsVisible: false, rightOffset: 8, barSpacing: 7, minBarSpacing: 2 },
      kineticScroll: { touch: true, mouse: false },
      handleScroll: { vertTouchDrag: false },
      localization: { locale: "pt-BR" },
    })
    candleRef.current = chart.addSeries(CandlestickSeries, {
      upColor: COLORS.up,
      downColor: COLORS.down,
      borderUpColor: COLORS.up,
      borderDownColor: COLORS.down,
      wickUpColor: COLORS.up,
      wickDownColor: COLORS.down,
      priceLineStyle: LineStyle.Dotted,
    })
    watermarkRef.current = createTextWatermark(chart.panes()[0], {
      horzAlign: "center",
      vertAlign: "center",
      lines: [{ text: market.symbol, color: t.watermark, fontSize: 64, fontStyle: "bold" }],
    })
    lineRef.current = chart.addSeries(LineSeries, { color: COLORS.accent, lineWidth: 2, visible: false })
    volumeRef.current = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    })
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })

    chart.subscribeCrosshairMove((param) => {
      const series = candleRef.current
      const d = series && param.time ? (param.seriesData.get(series) as Candle | undefined) : undefined
      hoverRef.current = !!d
      renderLegend(d && "open" in d ? d : lastCandleRef.current)
    })
    chartRef.current = chart
    setChartApi(chart)

    // Resizing inside the observer callback mutates layout synchronously and triggers
    // "ResizeObserver loop completed"; defer to the next frame instead of using autoSize.
    let resizeFrame: number | null = null
    const resizeObserver = new ResizeObserver(() => {
      if (resizeFrame != null) return
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = null
        const w = Math.floor(el.clientWidth)
        const h = Math.floor(el.clientHeight)
        if (w > 0 && h > 0) chart.resize(w, h)
      })
    })
    resizeObserver.observe(el)

    return () => {
      resizeObserver.disconnect()
      if (resizeFrame != null) cancelAnimationFrame(resizeFrame)
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
      setChartApi(null)
      chart.remove()
      chartRef.current = null
      candleRef.current = null
      lineRef.current = null
      volumeRef.current = null
      priceLinesRef.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Incrementa quando barsRef é substituído pelas velas do período atual; as marcas dependem disso.
  const [barsVersion, setBarsVersion] = useState(0)
  const tradeMarkersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  useEffect(() => {
    const main = candleRef.current
    if (!chartApi || !main) return
    tradeMarkersRef.current = createSeriesMarkers(main, [])
    return () => {
      try {
        tradeMarkersRef.current?.detach()
      } catch {}
      tradeMarkersRef.current = null
    }
  }, [chartApi])

  // Marcas B/S de cada execução (manual ou do robô) na vela em que aconteceu.
  const fillsSig = fills.map((f) => f.id).join(",")
  useEffect(() => {
    const plugin = tradeMarkersRef.current
    if (!plugin) return
    const bars = barsRef.current
    if (!displaySettings.tradeHistory || !bars.length) {
      plugin.setMarkers([])
      return
    }
    const step = INTERVAL_SECONDS[interval]
    const barTimeFor = (t: number) => {
      let lo = 0
      let hi = bars.length - 1
      if (t < bars[0].time || t >= bars[hi].time + step) return null
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (bars[mid].time <= t) lo = mid
        else hi = mid - 1
      }
      return bars[lo].time
    }
    const seen = new Set<string>()
    const markers: SeriesMarker<Time>[] = []
    for (const f of fills) {
      if (f.symbol !== market.symbol) continue
      const barTime = barTimeFor(Math.floor(new Date(f.created_at).getTime() / 1000))
      if (barTime == null) continue
      const key = `${barTime}:${f.side}`
      if (seen.has(key)) continue
      seen.add(key)
      const buy = f.side === "buy"
      markers.push({
        time: barTime as UTCTimestamp,
        position: buy ? "belowBar" : "aboveBar",
        shape: buy ? "arrowUp" : "arrowDown",
        color: buy ? COLORS.up : COLORS.down,
        text: buy ? "B" : "S",
        size: 1,
      })
    }
    markers.sort((a, b) => (a.time as number) - (b.time as number))
    plugin.setMarkers(markers)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fillsSig, displaySettings.tradeHistory, barsVersion, market.symbol, chartApi])

  // Layout effects: o canvas troca de cor no mesmo frame que o CSS, sem piscar o tema antigo.
  useLayoutEffect(() => {
    watermarkRef.current?.applyOptions({
      lines: [{ text: market.symbol, color: palette.watermark, fontSize: 64, fontStyle: "bold" }],
    })
  }, [market.symbol, palette])

  useLayoutEffect(() => {
    chartRef.current?.applyOptions(chartLayoutOptions(palette))
    if (!hoverRef.current) renderLegend(lastCandleRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette])

  useEffect(() => {
    const fmt = { type: "price" as const, precision: market.priceDecimals, minMove: 10 ** -market.priceDecimals }
    candleRef.current?.applyOptions({ priceFormat: fmt })
    lineRef.current?.applyOptions({ priceFormat: fmt })
  }, [market.priceDecimals])

  useEffect(() => {
    if (!candles?.length || !candleRef.current) return
    const bars: Candle[] = []
    let lastTime = -Infinity
    for (const c of candles) {
      const time = Math.floor(Number(c.time))
      if (!Number.isFinite(time) || time <= lastTime) continue
      const open = Number(c.open)
      const close = Number(c.close)
      const high = Number(c.high)
      const low = Number(c.low)
      if (![open, close, high, low].every(Number.isFinite)) continue
      bars.push({
        time,
        open,
        close,
        high: Math.max(high, open, close),
        low: Math.min(low, open, close),
        volume: Number(c.volume) || 0,
      })
      lastTime = time
    }
    if (!bars.length) return
    try {
      candleRef.current.setData(bars.map((c) => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })))
      lineRef.current?.setData(bars.map((c) => ({ time: c.time as UTCTimestamp, value: c.close })))
      volumeRef.current?.setData(
        bars.map((c) => ({ time: c.time as UTCTimestamp, value: c.volume, color: c.close >= c.open ? `${COLORS.up}55` : `${COLORS.down}55` })),
      )
    } catch (e) {
      console.error("[v0] Falha ao desenhar velas", e)
      return
    }
    lastCandleRef.current = { ...bars[bars.length - 1] }
    barsRef.current = bars
    setBarsVersion((v) => v + 1)
    if (!hoverRef.current) renderLegend(lastCandleRef.current)
    loadedKeyRef.current = key
    chartRef.current?.timeScale().scrollToRealTime()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, key])

  useEffect(() => {
    candleRef.current?.applyOptions({ visible: style === "candles" })
    lineRef.current?.applyOptions({ visible: style === "line" })
  }, [style])

  useEffect(() => {
    volumeRef.current?.applyOptions({ visible: showVolume && market.source !== "tradingview" })
  }, [showVolume, market.source])

  // Ticks do motor chegam varias vezes por segundo: agrupa em um update por frame.
  useEffect(() => {
    if (last == null) return
    pendingPriceRef.current = last
    if (rafRef.current != null) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null
      const price = pendingPriceRef.current
      const prev = lastCandleRef.current
      if (price == null || !prev || !candleRef.current) return
      const step = INTERVAL_SECONDS[intervalRef.current]
      const now = Math.floor(Date.now() / 1000)
      let next: Candle
      if (now < prev.time) return
      if (now < prev.time + step) {
        if (price === prev.close && price <= prev.high && price >= prev.low) return
        next = { ...prev, high: Math.max(prev.high, price), low: Math.min(prev.low, price), close: price }
      } else {
        const time = prev.time + Math.floor((now - prev.time) / step) * step
        next = { time, open: prev.close, high: Math.max(prev.close, price), low: Math.min(prev.close, price), close: price, volume: 0 }
      }
      lastCandleRef.current = next
      const bars = barsRef.current
      if (bars.length && bars[bars.length - 1].time === next.time) bars[bars.length - 1] = next
      else bars.push(next)
      const time = next.time as UTCTimestamp
      candleRef.current.update({ time, open: next.open, high: next.high, low: next.low, close: next.close })
      lineRef.current?.update({ time, value: next.close })
      if (!hoverRef.current) renderLegend(next)
    })
  }, [last])

  // Assinatura estavel: so redesenha as linhas quando algo realmente muda.
  const lineSpecs = useMemo<LineSpec[]>(() => {
    const out: LineSpec[] = []
    const add = (
      price: number | null | undefined,
      color: string,
      title: string,
      dashed = true,
      drag?: LineSpec["drag"],
    ) => {
      if (price) out.push({ price: Number(price), color, title, dashed, drag })
    }
    for (const p of positions) {
      if (p.symbol !== market.symbol) continue
      add(p.entry_price, p.side === "long" ? COLORS.up : COLORS.down, `${p.side === "long" ? "Long" : "Short"} ${p.qty}`, false)
      add(p.liquidation_price, COLORS.liq, "Liq.")
      add(p.take_profit, COLORS.up, "TP ⇕", true, { positionId: p.id, kind: "tp" })
      add(p.stop_loss, COLORS.down, "SL ⇕", true, { positionId: p.id, kind: "sl" })
      if (p.trailing_distance && p.trailing_peak) {
        const stop = p.side === "long" ? p.trailing_peak - p.trailing_distance : p.trailing_peak + p.trailing_distance
        add(stop, COLORS.down, "Trailing")
      }
    }
    for (const o of openOrders) {
      if (o.symbol !== market.symbol) continue
      add(o.price ?? o.trigger_price, o.side === "buy" ? COLORS.up : COLORS.down, `${o.side === "buy" ? "Compra" : "Venda"} ${o.qty}`)
    }
    return out
  }, [positions, openOrders, market.symbol])
  const linesSignature = JSON.stringify(lineSpecs)

  useEffect(() => {
    const series = candleRef.current
    if (!series) return
    for (const l of priceLinesRef.current) series.removePriceLine(l)
    priceLinesRef.current = []
    lineSpecsRef.current = []
    if (!showLines) return
    lineSpecsRef.current = lineSpecs
    for (const l of lineSpecs) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: l.price,
          color: l.color,
          title: l.title,
          lineWidth: 1,
          lineStyle: l.dashed ? LineStyle.Dashed : LineStyle.Solid,
          axisLabelVisible: true,
        }),
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesSignature, showLines])

  // Arraste de TP/SL: usa a fase de captura para ter prioridade sobre o pan do gráfico e as ferramentas de desenho.
  useEffect(() => {
    const el = containerRef.current
    const chart = chartApi
    if (!el || !chart) return
    let dragging: { index: number; price: number; startY: number; moved: boolean } | null = null

    const hit = (y: number) => {
      const series = candleRef.current
      if (!series) return -1
      return lineSpecsRef.current.findIndex((l) => {
        if (!l.drag) return false
        const coord = series.priceToCoordinate(l.price)
        return coord != null && Math.abs(coord - y) <= DRAG_HIT_PX
      })
    }
    const localY = (e: PointerEvent) => e.clientY - el.getBoundingClientRect().top

    const onDown = (e: PointerEvent) => {
      // No toque, rolar/aproximar o gráfico perto da linha arrastava o SL até o preço atual e
      // fechava a posição. Arraste só com mouse/caneta; no celular o TP/SL é editado pelo botão.
      if (e.button !== 0 || e.pointerType === "touch") return
      const y = localY(e)
      const index = hit(y)
      if (index < 0) return
      e.stopPropagation()
      e.preventDefault()
      dragging = { index, price: lineSpecsRef.current[index].price, startY: y, moved: false }
      chart.applyOptions({ handleScroll: false, handleScale: false })
      el.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      const y = localY(e)
      if (!dragging) {
        el.style.cursor = hit(y) >= 0 ? "ns-resize" : ""
        return
      }
      e.stopPropagation()
      if (!dragging.moved && Math.abs(y - dragging.startY) < 4) return
      dragging.moved = true
      const price = candleRef.current?.coordinateToPrice(y)
      if (price == null || price <= 0) return
      const rounded = Number(price.toFixed(decimalsRef.current))
      dragging.price = rounded
      const spec = lineSpecsRef.current[dragging.index]
      priceLinesRef.current[dragging.index]?.applyOptions({
        price: rounded,
        title: `${spec.drag?.kind === "tp" ? "TP" : "SL"} ${formatPrice(rounded, decimalsRef.current)}`,
      })
    }
    const restore = (index: number) => {
      const spec = lineSpecsRef.current[index]
      if (!spec) return
      priceLinesRef.current[index]?.applyOptions({ price: spec.price, title: spec.title })
    }
    const finish = (e: PointerEvent, apply: boolean) => {
      if (!dragging) return
      e.stopPropagation()
      const { index, price, moved } = dragging
      const spec = lineSpecsRef.current[index]
      dragging = null
      el.style.cursor = ""
      chart.applyOptions({ handleScroll: true, handleScale: true })
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
      if (!apply || !moved || !spec?.drag || price === spec.price) {
        restore(index)
        return
      }
      const kind = spec.drag.kind === "tp" ? "Take profit" : "Stop loss"
      const current = lastCandleRef.current?.close
      const d = decimalsRef.current
      const near = current != null && Math.abs(price - current) / current < 0.001
      const ok = window.confirm(
        `Mover ${kind} para ${formatPrice(price, d)}?` +
          (current != null ? `\nPreço atual: ${formatPrice(current, d)}.` : "") +
          (near ? "\n\nAtenção: está muito perto do preço atual e pode fechar a posição imediatamente." : ""),
      )
      if (!ok) {
        restore(index)
        return
      }
      onLineDragRef.current?.(spec.drag.positionId, spec.drag.kind, price)
    }
    const onUp = (e: PointerEvent) => finish(e, true)
    // Gesto interrompido pelo navegador: nunca grava o preço onde o dedo/ponteiro parou.
    const onCancel = (e: PointerEvent) => finish(e, false)

    el.addEventListener("pointerdown", onDown, true)
    el.addEventListener("pointermove", onMove, true)
    el.addEventListener("pointerup", onUp, true)
    el.addEventListener("pointercancel", onCancel, true)
    return () => {
      el.removeEventListener("pointerdown", onDown, true)
      el.removeEventListener("pointermove", onMove, true)
      el.removeEventListener("pointerup", onUp, true)
      el.removeEventListener("pointercancel", onCancel, true)
    }
  }, [chartApi])

  const textBtn = (active: boolean) =>
    cn(
      "shrink-0 rounded px-1.5 py-0.5 text-xs transition-colors",
      active ? "font-semibold text-term-accent" : "text-term-muted hover:text-term-text",
    )
  const iconBtn = (active: boolean) =>
    cn(
      "relative flex size-7 shrink-0 items-center justify-center rounded transition-colors",
      active ? "text-term-accent" : "text-term-muted hover:bg-term-line/60 hover:text-term-text",
    )

  const clockRef = useRef<HTMLSpanElement>(null)
  const [scaleMode, setScaleMode] = useState<PriceScaleMode>(PriceScaleMode.Normal)
  const [autoScale, setAutoScale] = useState(true)

  const openEditor = () => setEditorOpen(true)

  useEffect(() => {
    const tick = () => {
      if (clockRef.current) clockRef.current.textContent = `${new Date().toISOString().slice(11, 19)} UTC`
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    chartRef.current?.priceScale("right").applyOptions({ mode: scaleMode, autoScale })
  }, [scaleMode, autoScale, chartApi])

  const showRange = (seconds: number) => {
    const total = barsRef.current.length
    if (!total) return
    const count = Math.max(10, Math.round(seconds / INTERVAL_SECONDS[interval]))
    chartRef.current?.timeScale().setVisibleLogicalRange({ from: Math.max(0, total - count), to: total + 4 })
  }

  const takeScreenshot = () => {
    const canvas = chartRef.current?.takeScreenshot()
    if (!canvas) return
    canvas.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = Object.assign(document.createElement("a"), {
        href: url,
        download: `${market.symbol}-${interval}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`,
      })
      a.click()
      URL.revokeObjectURL(url)
    })
  }

  return (
    <section aria-label="Gráfico" className="flex h-full flex-col bg-term-panel">
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-term-line px-3">
        <div className="min-w-0 overflow-x-auto [scrollbar-width:none]">{toolbarExtra}</div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" title="Ajustar gráfico" aria-label="Ajustar gráfico" onClick={() => chartRef.current?.timeScale().fitContent()} className={iconBtn(false)}>
            <Square className="size-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>
          {toolbarEnd}
        </div>
      </div>

      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-term-line px-2">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
          <div role="radiogroup" aria-label="Intervalo" className="flex shrink-0 items-center gap-0.5">
            {INTERVALS.map((i) => (
              <button
                key={i}
                role="radio"
                aria-checked={interval === i}
                onClick={() => {
                  setIntervalValue(i)
                  onIntervalChange(i)
                }}
                className={textBtn(interval === i)}
              >
                {INTERVAL_LABEL[i]}
              </button>
            ))}
          </div>
          <span className="mx-1 h-4 w-px shrink-0 bg-term-line" aria-hidden="true" />
          <div role="radiogroup" aria-label="Tipo de gráfico" className="flex shrink-0 items-center gap-0.5">
            <button role="radio" title="Velas" aria-label="Velas" aria-checked={style === "candles"} onClick={() => setStyle("candles")} className={iconBtn(style === "candles")}>
              <ChartCandlestick className="size-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button role="radio" title="Linha" aria-label="Linha" aria-checked={style === "line"} onClick={() => setStyle("line")} className={iconBtn(style === "line")}>
              <ChartLine className="size-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
          {market.source !== "tradingview" && (
            <button title="Volume" aria-label="Volume" aria-pressed={showVolume} onClick={() => setShowVolume((v) => !v)} className={iconBtn(showVolume)}>
              <ChartColumn className="size-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
          <ChartDisplayMenu
            value={{ ...displaySettings, currentOrders: showLines }}
            onChange={(next) => {
              setDisplaySettings(next)
              setShowLines(next.currentOrders)
            }}
            className={iconBtn(false)}
          />
          <button
            title={`Scripts${activeScripts.length ? ` (${activeScripts.length})` : ""}`}
            aria-label="Scripts"
            aria-haspopup="dialog"
            onClick={openEditor}
            className={iconBtn(activeScripts.length > 0)}
          >
            <Code className="size-4" strokeWidth={1.5} aria-hidden="true" />
            {activeScripts.length > 0 && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-term-down" aria-hidden="true" />}
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button type="button" title="Capturar imagem" aria-label="Capturar imagem do gráfico" onClick={takeScreenshot} className={iconBtn(false)}>
            <Camera className="size-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>
      <ScriptEditor
        open={editorOpen}
        onOpenChange={setEditorOpen}
        store={scriptStore}
        errors={scriptErrors}
        account={account}
        symbol={market.symbol}
        availableBalance={availableBalance}
        authenticated={authenticated}
        interval={interval}
        initialSettings={autoBotStatus?.settings}
        onSelectInterval={(next) => {
          setIntervalValue(next)
          onIntervalChange(next)
        }}
        onStartAuto={onStartAuto}
      />

      <div className="flex min-h-0 flex-1">
      <DrawingToolbar
        state={drawing}
        onZoomIn={() => {
          const ts = chartRef.current?.timeScale()
          if (ts) ts.applyOptions({ barSpacing: Math.min(50, ts.options().barSpacing * 1.4) })
        }}
      />
      <div className="relative min-h-0 min-w-0 flex-1">
        {autoBotStatus && (
          <aside aria-label="Painel do robô automático" className="pointer-events-auto absolute right-2 top-10 z-30 w-64 max-w-[calc(100%-1rem)] rounded-lg border border-term-up/30 bg-term-panel/95 p-3 text-xs text-term-text shadow-lg backdrop-blur-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-term-up">TRADER SIGNAL PRO · Ativo</p>
                <p className="mt-0.5 truncate text-term-muted">
                  {autoBotStatus.settings.symbol} · {autoBotStatus.settings.timeframe.toUpperCase()} · {autoBotStatus.settings.account === "demo" ? "Demo" : "Real"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoPanelExpanded((v) => !v)}
                  className="text-term-muted underline underline-offset-2 hover:text-term-text sm:hidden"
                  aria-expanded={autoPanelExpanded}
                >
                  {autoPanelExpanded ? "Menos" : "Detalhes"}
                </button>
                <button type="button" onClick={() => setEditorOpen(true)} className="text-term-muted underline underline-offset-2 hover:text-term-text">
                  Configurar
                </button>
              </div>
            </div>
            <div className={cn("mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]", autoPanelExpanded ? "grid" : "hidden sm:grid")}>
              <span className="text-term-muted">Margem · alavancagem</span>
              <span className="text-right font-mono">{autoBotStatus.settings.marginUsd} · {autoBotStatus.settings.leverage}x</span>
              <span className="text-term-muted">Stop · alvo</span>
              <span className="text-right font-mono">{autoBotStatus.settings.stopLossPercent}% · {autoBotStatus.settings.takeProfitPercent}%</span>
              <span className="text-term-muted">Resultado / meta diária</span>
              <span className={cn("text-right font-mono", autoBotStatus.dailyPnlPercent >= 0 ? "text-term-up" : "text-term-down")}>
                {autoBotStatus.dailyPnlPercent >= 0 ? "+" : ""}{autoBotStatus.dailyPnlPercent.toFixed(2)}% / {autoBotStatus.settings.dailyTargetPercent}%
              </span>
              <span className="text-term-muted">Perda máxima diária</span>
              <span className="text-right font-mono">−{autoBotStatus.settings.dailyLossPercent}%</span>
              <span className="text-term-muted">Entradas hoje</span>
              <span className="text-right font-mono">{autoBotStatus.tradesToday}/{autoBotStatus.settings.maxTradesPerDay}</span>
            </div>
            {autoBotStatus.lastEvent && (
              <p aria-live="polite" className="mt-2 rounded bg-term-bg/70 px-2 py-1.5 text-[11px] leading-snug text-term-text">
                <span className="text-term-muted">Último evento: </span>
                {autoBotStatus.lastEvent}
              </p>
            )}
            <button type="button" onClick={onStopAuto} className="mt-2 w-full rounded border border-term-line py-1.5 font-semibold text-term-muted hover:bg-term-line hover:text-term-text">
              Parar automação
            </button>
          </aside>
        )}
        {chartApi && (
          <DrawingLayer
            state={drawing}
            chart={chartApi}
            getSeries={getSeries}
            barsRef={barsRef}
            step={INTERVAL_SECONDS[interval]}
            decimals={market.priceDecimals}
          />
        )}
        <div className="pointer-events-none absolute left-3 top-2 z-10 flex flex-wrap items-center gap-x-2 font-mono text-[11px]">
          <span className="font-sans font-semibold text-term-text">
            {market.symbol} · {INTERVAL_LABEL[interval]}
          </span>
          <span ref={legendRef} className="whitespace-pre" />
          {activeScripts.length > 0 && (
            <span className="pointer-events-auto flex basis-full flex-wrap gap-1 pt-0.5 font-sans">
              {activeScripts.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setEditorOpen(true)}
                  title={scriptErrors[s.id] ?? s.name}
                  className={cn(
                    "rounded bg-term-bg/80 px-1.5 py-px text-[10px]",
                    scriptErrors[s.id] ? "text-term-down" : "text-term-muted hover:text-term-text",
                  )}
                >
                  {s.name}
                  {scriptErrors[s.id] ? " · erro" : ""}
                </button>
              ))}
            </span>
          )}
        </div>
        {scriptPanels.length > 0 && (
          <div className="absolute right-16 top-2 z-10 flex max-w-44 flex-col gap-1">
            {scriptPanels.map((p, idx) => (
              <section
                key={idx}
                aria-label={p.title || p.rows[0]?.label || "Painel do script"}
                className="overflow-hidden rounded border border-term-line bg-term-bg/90 font-mono text-[10px] leading-tight"
              >
                <button
                  type="button"
                  onClick={() => setPanelOpen((v) => !v)}
                  aria-expanded={panelOpen}
                  className="flex min-h-6 w-full items-center justify-between gap-3 px-2 py-1 text-left"
                >
                  <span className="truncate font-semibold" style={{ color: p.rows[0]?.color }}>
                    {p.title || p.rows[0]?.label}
                  </span>
                  <span style={{ color: p.rows[0]?.color }}>{p.title ? (panelOpen ? "−" : "+") : p.rows[0]?.value}</span>
                </button>
                {panelOpen && (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-term-line px-2 py-1">
                    {(p.title ? p.rows : p.rows.slice(1)).map((r, i) => (
                      <div key={i} className="contents">
                        <dt className="text-term-muted">{r.label}</dt>
                        <dd className="text-right font-semibold" style={{ color: r.color }}>
                          {r.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </section>
            ))}
          </div>
        )}
        {(isLoading || error) && !candles && (
          <p className="absolute inset-0 z-10 flex items-center justify-center text-xs text-term-muted">
            {error ? (error as Error).message : "Carregando gráfico..."}
          </p>
        )}
        <div ref={containerRef} className="absolute inset-0 touch-pan-y overflow-hidden" />
      </div>
      </div>

      <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-t border-term-line px-2">
        <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]">
          {RANGES.map(([label, seconds]) => (
            <button key={label} type="button" onClick={() => showRange(seconds)} className={textBtn(false)}>
              {label}
            </button>
          ))}
          <span className="mx-1 h-4 w-px shrink-0 bg-term-line" aria-hidden="true" />
          <button
            type="button"
            title="Ir para tempo real"
            aria-label="Ir para tempo real"
            onClick={() => chartRef.current?.timeScale().scrollToRealTime()}
            className={iconBtn(false)}
          >
            <ArrowRightToLine className="size-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span ref={clockRef} className="hidden pr-2 font-mono text-xs text-term-text sm:inline" />
          <button
            type="button"
            aria-pressed={scaleMode === PriceScaleMode.Percentage}
            onClick={() => setScaleMode((m) => (m === PriceScaleMode.Percentage ? PriceScaleMode.Normal : PriceScaleMode.Percentage))}
            className={textBtn(scaleMode === PriceScaleMode.Percentage)}
          >
            %
          </button>
          <button
            type="button"
            aria-pressed={scaleMode === PriceScaleMode.Logarithmic}
            onClick={() => setScaleMode((m) => (m === PriceScaleMode.Logarithmic ? PriceScaleMode.Normal : PriceScaleMode.Logarithmic))}
            className={textBtn(scaleMode === PriceScaleMode.Logarithmic)}
          >
            log
          </button>
          <button type="button" aria-pressed={autoScale} onClick={() => setAutoScale((v) => !v)} className={textBtn(autoScale)}>
            auto
          </button>
        </div>
      </div>
    </section>
  )
}

export const PriceChart = memo(PriceChartImpl)
