import type { Position } from "./types"

/** Na conta real, operação do robô com stop só sai quando o resultado bate um dos limites. */
export const ROBOT_LOCK_MESSAGE =
  "Na conta real, uma operação aberta pelo robô só fecha no STOP GAIN ou no STOP LOSS."

type Lockable = Pick<Position, "is_demo" | "take_profit" | "stop_loss"> & {
  source?: Position["source"]
  lock_manual_close?: boolean | null
  stop_gain_pct?: number | null
  stop_loss_pct?: number | null
}

export function robotPositionLocked(pos: Lockable) {
  if (pos.is_demo || pos.source !== "robo") return false
  return (
    pos.lock_manual_close === true ||
    (pos.take_profit != null && pos.stop_loss != null) ||
    (pos.stop_gain_pct != null && pos.stop_loss_pct != null)
  )
}

/** Resultado da margem, já com a alavancagem. +50 fecha no gain; -50 fecha no loss. */
export function resultStopHit(
  side: "long" | "short",
  entry: number,
  last: number,
  leverage: number,
  gainPct: number | null | undefined,
  lossPct: number | null | undefined,
): "take_profit" | "stop_loss" | null {
  if (!(entry > 0) || !(last > 0)) return null
  const move = side === "long" ? (last - entry) / entry : (entry - last) / entry
  const roe = move * Math.max(1, leverage) * 100
  if (lossPct != null && Number.isFinite(lossPct) && roe <= -Math.abs(lossPct)) return "stop_loss"
  if (gainPct != null && Number.isFinite(gainPct) && roe >= Math.abs(gainPct)) return "take_profit"
  return null
}

export function priceFromResultPercent(
  side: "buy" | "sell",
  entry: number,
  percent: number,
  leverage: number,
  decimals: number,
  kind: "sl" | "tp",
) {
  const move = Math.abs(percent) / 100 / Math.max(1, leverage)
  const up = kind === "tp" ? side === "buy" : side === "sell"
  const raw = up ? entry * (1 + move) : entry * (1 - move)
  const factor = 10 ** decimals
  return Math.round(raw * factor) / factor
}
