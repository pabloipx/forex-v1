import { after, NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { createAdminClient } from "@/lib/supabase/server"
import { errorResponse, requireUser } from "@/lib/futures/http"
import { GROK_PAUSED, grokPausedMessage } from "@/lib/iagrok/constants"
import { getBot, grokSettingsSchema, listEvents, performance, saveBot, syncClosed, tick } from "@/lib/iagrok/engine"
import { sweep } from "@/lib/futures/engine"

export const dynamic = "force-dynamic"

async function snapshot(userId: string) {
  // Saídas por TP/SL/manual entram no log mesmo com o robô desligado.
  await syncClosed(userId).catch(() => null)
  const bot = await getBot(userId)
  const isDemo = bot.settings.account === "demo"
  const admin = createAdminClient()
  const [events, perf, balance, positions] = await Promise.all([
    listEvents(userId),
    performance(userId, isDemo),
    admin.from("user_balances").select("balance_real, balance_demo").eq("user_id", userId).maybeSingle(),
    admin
      .from("futures_positions")
      .select("id, symbol, side, qty, entry_price, leverage, margin, take_profit, stop_loss, opened_at")
      .eq("user_id", userId)
      .eq("is_demo", isDemo)
      .eq("status", "open")
      .order("opened_at", { ascending: false }),
  ])
  return {
    ...bot,
    events,
    performance: perf,
    balance: Number((isDemo ? balance.data?.balance_demo : balance.data?.balance_real) ?? 0),
    balances: { demo: Number(balance.data?.balance_demo ?? 0), real: Number(balance.data?.balance_real ?? 0) },
    positions: (positions.data ?? []).map((p) => ({
      ...p,
      qty: Number(p.qty),
      entry_price: Number(p.entry_price),
      margin: Number(p.margin),
      take_profit: p.take_profit == null ? null : Number(p.take_profit),
      stop_loss: p.stop_loss == null ? null : Number(p.stop_loss),
    })),
  }
}

export async function GET() {
  try {
    const user = await requireUser()
    await sweep(user.id).catch((e) => console.error("[iagrok] sweep falhou:", (e as Error).message))
    const data = await snapshot(user.id)
    // Cada consulta da página também faz o robô rodar (no máximo uma rodada a cada 20s).
    if (data.running && !GROK_PAUSED) after(() => tick(user.id).catch((e) => console.error("[iagrok]", (e as Error).message)))
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    return errorResponse(e)
  }
}

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), settings: grokSettingsSchema, confirmReal: z.boolean().optional() }),
  z.object({ action: z.literal("stop") }),
  z.object({ action: z.literal("save"), settings: grokSettingsSchema }),
])

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 })
    }
    const a = parsed.data
    if (a.action !== "stop" && a.settings.account !== "real") {
      return NextResponse.json({ error: "A iagrok só opera na conta real" }, { status: 400 })
    }
    if (a.action === "start") {
<<<<<<< HEAD
      if (GROK_PAUSED) {
        return NextResponse.json({ error: grokPausedMessage() }, { status: 403 })
      }
      a.settings.account = "real"
      if (!a.confirmReal) {
        return NextResponse.json({ error: "Confirme que o robô vai operar com o seu saldo real" }, { status: 400 })
=======
      if (!a.confirmReal) {
        return NextResponse.json({ error: "Confirme que o robô vai operar com saldo real" }, { status: 400 })
>>>>>>> fe2cce3 (Impede a iagrok de operar na conta demo.)
      }
      await saveBot(user.id, { running: true, settings: a.settings })
      await tick(user.id)
    } else if (a.action === "stop") {
      await saveBot(user.id, { running: false })
    } else {
      a.settings.account = "real"
      await saveBot(user.id, { settings: a.settings })
    }
    return NextResponse.json(await snapshot(user.id))
  } catch (e) {
    return errorResponse(e)
  }
}
