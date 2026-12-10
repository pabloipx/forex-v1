export type GrokAccount = "demo" | "real"

export interface GrokSettings {
  account: GrokAccount
  marginUsd: number
  leverage: number
  takeProfitPercent: number
  stopLossPercent: number
  maxOpen: number
  maxTradesPerDay: number
  universe: number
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

export interface GrokEvent {
  id: number
  kind: "open" | "close" | "info" | "error"
  is_demo: boolean
  symbol: string | null
  side: string | null
  price: number | null
  qty: number | null
  pnl: number | null
  message: string | null
  created_at: string
}

export interface GrokPosition {
  id: string
  symbol: string
  side: "long" | "short"
  qty: number
  entry_price: number
  leverage: number
  margin: number
  take_profit: number | null
  stop_loss: number | null
  opened_at: string
}

export interface GrokSnapshot {
  running: boolean
  settings: GrokSettings
  startedAt: string | null
  lastTickAt: string | null
  stats: {
    scanned?: number
    signals?: number
    safety?: number
    focus?: string
    focusSide?: "buy" | "sell" | null
    candidates?: GrokCandidate[]
    lastScanAt?: string
    lastMessage?: string
  }
  events: GrokEvent[]
  performance: { trades: number; closed: number; wins: number; losses: number; winRate: number; pnl: number }
  balance: number
  balances: { demo: number; real: number }
  positions: GrokPosition[]
  gate: { enabled: boolean; minUsd: number }
}

export const usd = (v: number, digits = 2) =>
  v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const signedUsd = (v: number) => `${v >= 0 ? "+" : "-"}$${usd(Math.abs(v), Math.abs(v) < 0.01 && v !== 0 ? 4 : 2)}`

export const pair = (symbol: string) => symbol.replace(/USDT$/, "/USDT")
