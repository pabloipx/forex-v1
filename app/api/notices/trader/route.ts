import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { DEFAULT_TRADER_NOTICE, parseTraderNotice, TRADER_NOTICE_KEY } from "@/lib/notices/trader-notice"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const { data, error } = await createAdminClient()
      .from("platform_settings")
      .select("setting_value")
      .eq("setting_key", TRADER_NOTICE_KEY)
      .maybeSingle()
    if (error) throw error
    const notice = data ? parseTraderNotice(data.setting_value) : DEFAULT_TRADER_NOTICE
    if (!notice?.enabled) return NextResponse.json({ notice: null })
    return NextResponse.json({ notice: notice ?? DEFAULT_TRADER_NOTICE })
  } catch {
    return NextResponse.json({ notice: DEFAULT_TRADER_NOTICE })
  }
}
