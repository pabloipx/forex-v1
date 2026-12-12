import { after, NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { createAdminClient } from "@/lib/supabase/server"
import { errorResponse, requireUser } from "@/lib/futures/http"
import { getGrokMinGate, grokMinError } from "@/lib/iagrok/constants"
import { getBot, grokSettingsSchema, listEvents, performance, saveBot, syncClosed, tick } from "@/lib/iagrok/engine"
import { sweep } from "@/lib/futures/engine"

export const dynamic = "force-dynamic"

async function snapshot(userId: string) {
  // Saídas por TP/SL/manual entram no log mesmo com o robô desligado.
  await syncClosed(userId).catch(() => null)
  const bot = await getBot(userId)
  const isDemo = bot.settings.account === "demo"
  const admin = createAdminClient()
  const [events, perf, balance, positions, gate] = await Promise.all([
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
    getGrokMinGate(admin),
  ])
  return {
    ...bot,
    events,
    performance: perf,
    gate,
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
    if (data.running) after(() => tick(user.id).catch((e) => console.error("[iagrok]", (e as Error).message)))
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
    if (a.action === "start") {
      if (a.settings.account === "real" && !a.confirmReal) {
        return NextResponse.json({ error: "Confirme que o robô vai operar com saldo real" }, { status: 400 })
      }
      const admin = createAdminClient()
      const [gate, balRes] = await Promise.all([
        getGrokMinGate(admin),
        admin.from("user_balances").select("balance_real").eq("user_id", user.id).maybeSingle(),
      ])
      if (gate.enabled && Number(balRes.data?.balance_real ?? 0) < gate.minUsd) {
        return NextResponse.json({ error: grokMinError(gate.minUsd) }, { status: 403 })
      }
      await saveBot(user.id, { running: true, settings: a.settings })
      await tick(user.id)
    } else if (a.action === "stop") {
      await saveBot(user.id, { running: false })
    } else {
      await saveBot(user.id, { settings: a.settings })
    }
    return NextResponse.json(await snapshot(user.id))
  } catch (e) {
    return errorResponse(e)
  }
}
