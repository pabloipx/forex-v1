/** Padrão: exigir US$ 6.000 de saldo real para ligar a IA Grok. */
export const DEFAULT_GROK_MIN_BALANCE_USD = 6000

/** @deprecated Use DEFAULT_GROK_MIN_BALANCE_USD ou getGrokMinGate(). */
export const GROK_MIN_BALANCE_USD = DEFAULT_GROK_MIN_BALANCE_USD

export type GrokMinGate = {
  enabled: boolean
  minUsd: number
}

function parseBool(raw: unknown, fallback: boolean) {
  if (raw === true) return true
  if (raw === false) return false
  const s = String(raw ?? "")
    .replace(/"/g, "")
    .trim()
    .toLowerCase()
  if (s === "true") return true
  if (s === "false") return false
  return fallback
}

function parseUsd(raw: unknown, fallback: number) {
  const n = Number(
    String(raw ?? "")
      .replace(/"/g, "")
      .replace(",", "."),
  )
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export async function getGrokMinGate(admin: { from: (table: string) => any }): Promise<GrokMinGate> {
  const { data } = await admin
    .from("platform_settings")
    .select("setting_key, setting_value")
    .in("setting_key", ["grok_min_enabled", "grok_min_usd"])

  const map = new Map((data ?? []).map((s) => [s.setting_key, s.setting_value]))
  return {
    enabled: parseBool(map.get("grok_min_enabled"), true),
    minUsd: parseUsd(map.get("grok_min_usd"), DEFAULT_GROK_MIN_BALANCE_USD),
  }
}

export function grokMinError(minUsd: number) {
  const amount = minUsd.toLocaleString("pt-BR", { maximumFractionDigits: 0 })
  return `A IA Grok só funciona para quem depositou no mínimo US$ ${amount} na conta para operar.`
}
