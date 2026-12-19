import { NextResponse } from "next/server"
import { z } from "zod"
import { isAdminRequest, unauthorizedResponse } from "@/lib/admin/session"
import { createAdminClient } from "@/lib/supabase/admin"
import { DEFAULT_TRADER_NOTICE, parseTraderNotice, TRADER_NOTICE_KEY } from "@/lib/notices/trader-notice"

export const dynamic = "force-dynamic"

const schema = z.object({
  enabled: z.boolean(),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(4000),
})

export async function GET() {
  if (!(await isAdminRequest())) return unauthorizedResponse()
  const { data } = await createAdminClient()
    .from("platform_settings")
    .select("setting_value")
    .eq("setting_key", TRADER_NOTICE_KEY)
    .maybeSingle()
  return NextResponse.json({ notice: parseTraderNotice(data?.setting_value) ?? DEFAULT_TRADER_NOTICE })
}

export async function POST(request: Request) {
  if (!(await isAdminRequest())) return unauthorizedResponse()
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Revise o título e o texto do aviso." }, { status: 400 })
  const notice = { ...parsed.data, updatedAt: new Date().toISOString() }
  const { error } = await createAdminClient()
    .from("platform_settings")
    .upsert({ setting_key: TRADER_NOTICE_KEY, setting_value: notice, updated_at: notice.updatedAt }, { onConflict: "setting_key" })
  if (error) return NextResponse.json({ error: "Não foi possível salvar o aviso." }, { status: 500 })
  return NextResponse.json({ notice })
}
