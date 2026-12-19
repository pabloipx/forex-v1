import { NextResponse, type NextRequest } from "next/server"
import { sweep } from "@/lib/futures/engine"
import { tickAllRunning } from "@/lib/iagrok/engine"
import { isSupabaseAdminConfigured } from "@/lib/supabase/env"

export const dynamic = "force-dynamic"

// Processa ordens limite, TP/SL e liquidacoes de TODAS as contas, inclusive de quem
// esta offline. Usuarios com a tela aberta ja sao processados a cada consulta de estado.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 })
  }
  try {
    const result = await sweep()
    // Poucos robôs por minuto. Cinquenta rodadas junto com a varredura global
    // seguravam conexões até a próxima execução e o banco parava de responder.
    await tickAllRunning(5).catch((e) => console.error("[iagrok] cron falhou:", (e as Error).message))
    return NextResponse.json(result)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
