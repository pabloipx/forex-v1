import { after, NextResponse } from "next/server"
import { errorResponse, requireUser } from "@/lib/futures/http"
import { getBot, tick } from "@/lib/iagrok/engine"

export const dynamic = "force-dynamic"

/** Estado resumido do robô para a tela de negociação (também mantém o robô rodando enquanto ela está aberta). */
export async function GET() {
  try {
    const user = await requireUser()
    const bot = await getBot(user.id)
    if (bot.running) after(() => tick(user.id).catch((e) => console.error("[iagrok]", (e as Error).message)))
    return NextResponse.json(
      {
        running: bot.running,
        account: bot.settings.account,
        focus: bot.stats.focus ?? null,
        lastMessage: bot.stats.lastMessage ?? null,
      },
      { headers: { "Cache-Control": "no-store" } },
    )
  } catch (e) {
    return errorResponse(e)
  }
}
