import { NextResponse, type NextRequest } from "next/server"
import { listPositionHistory } from "@/lib/futures/engine"
import { errorResponse, requireUser } from "@/lib/futures/http"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const isDemo = params.get("account") === "demo"
  const beforeRaw = params.get("before")
  const before = beforeRaw && !Number.isNaN(Date.parse(beforeRaw)) ? new Date(beforeRaw).toISOString() : undefined
  try {
    const user = await requireUser()
    const data = await listPositionHistory(user.id, isDemo, before)
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    return errorResponse(e)
  }
}
