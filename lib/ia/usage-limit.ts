// Limite de uso da IA por usuário. Fica em platform_settings, que já existe,
// para não exigir coluna nova nem script no banco da outra conta.

export const IA_LIMIT_PREFIX = "ia_usage_limit:"

export function iaLimitKey(userId: string) {
  return `${IA_LIMIT_PREFIX}${userId}`
}

export function parseIaLimit(value: unknown): number | null {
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
    typeof raw === "object" && raw && "maxAmount" in raw
      ? Number((raw as { maxAmount: unknown }).maxAmount)
      : Number(raw)
  if (!Number.isFinite(amount) || amount <= 0) return null
  return Math.round(amount * 100) / 100
}

export async function readIaLimits(
  supabase: { from: (table: string) => any },
  userIds?: string[],
): Promise<Map<string, number>> {
  let query = supabase.from("platform_settings").select("setting_key, setting_value").like("setting_key", `${IA_LIMIT_PREFIX}%`)
  if (userIds && userIds.length > 0) {
    query = query.in(
      "setting_key",
      userIds.map((id) => iaLimitKey(id)),
    )
  }
  const { data } = await query
  const limits = new Map<string, number>()
  for (const row of data || []) {
    const userId = String(row.setting_key || "").slice(IA_LIMIT_PREFIX.length)
    const amount = parseIaLimit(row.setting_value)
    if (userId && amount != null) limits.set(userId, amount)
  }
  return limits
}

export async function saveIaLimit(
  supabase: { from: (table: string) => any },
  userId: string,
  raw: unknown,
) {
  const amount = parseIaLimit(raw)
  const key = iaLimitKey(userId)
  if (amount == null) {
    const { error } = await supabase.from("platform_settings").delete().eq("setting_key", key)
    if (error) throw error
    return null
  }
  const { error } = await supabase.from("platform_settings").upsert(
    {
      setting_key: key,
      setting_value: JSON.stringify({ maxAmount: amount }),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" },
  )
  if (error) throw error
  return amount
}
