// Teto do robô por usuário, em reais. Fica em platform_settings, que já existe,
// para valer sem coluna nova no banco.

export const ROBOT_LIMIT_PREFIX = "robot_limit_brl:"
export const MIN_ROBOT_MARGIN_USD = 5

type SettingsClient = {
  from: (table: string) => any
}

export function robotLimitKey(userId: string) {
  return `${ROBOT_LIMIT_PREFIX}${userId}`
}

export function parseRobotLimit(value: unknown): number | null {
  if (value == null || value === "") return null
  let raw: unknown = value
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return null
    try {
      raw = JSON.parse(trimmed)
    } catch {
      raw = trimmed
    }
  }
  const amount =
    typeof raw === "object" && raw && "maxBrl" in raw
      ? Number((raw as { maxBrl: unknown }).maxBrl)
      : Number(raw)
  if (!Number.isFinite(amount) || amount <= 0) return null
  return Math.round(amount * 100) / 100
}

export function robotRoomUsd(limitBrl: number, rate: number, usedMarginUsd: number) {
  if (!(rate > 0)) return 0
  return Math.round((limitBrl / rate - usedMarginUsd) * 100) / 100
}

/** Margem desta entrada, ou null se o que resta não cobre o mínimo. */
export function cappedRobotMarginUsd(wantedUsd: number, roomUsd: number) {
  if (roomUsd < MIN_ROBOT_MARGIN_USD) return null
  return Math.min(wantedUsd, roomUsd)
}

export async function readRobotLimits(supabase: SettingsClient, userIds?: string[]): Promise<Map<string, number>> {
  let query = supabase.from("platform_settings").select("setting_key, setting_value").like("setting_key", `${ROBOT_LIMIT_PREFIX}%`)
  if (userIds && userIds.length > 0) {
    query = query.in(
      "setting_key",
      userIds.map((id) => robotLimitKey(id)),
    )
  }
  const { data } = await query
  const limits = new Map<string, number>()
  for (const row of data || []) {
    const userId = String(row.setting_key || "").slice(ROBOT_LIMIT_PREFIX.length)
    const amount = parseRobotLimit(row.setting_value)
    if (userId && amount != null) limits.set(userId, amount)
  }
  return limits
}

export async function readRobotLimit(supabase: SettingsClient, userId: string): Promise<number | null> {
  const limits = await readRobotLimits(supabase, [userId])
  return limits.get(userId) ?? null
}

export async function saveRobotLimit(supabase: SettingsClient, userId: string, raw: unknown) {
  const amount = parseRobotLimit(raw)
  const key = robotLimitKey(userId)
  if (amount == null) {
    const { error } = await supabase.from("platform_settings").delete().eq("setting_key", key)
    if (error) throw error
    return null
  }
  const { error } = await supabase.from("platform_settings").upsert(
    {
      setting_key: key,
      setting_value: { maxBrl: amount },
      description: "Teto do robô deste cliente, em reais",
      is_public: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" },
  )
  if (error) throw error
  return amount
}
