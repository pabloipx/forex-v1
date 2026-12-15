import { NextResponse } from "next/server"
import { isAdminRequest, unauthorizedResponse } from "@/lib/admin/session"
import { listMarketingLeads, marketingLeadsCsv } from "@/lib/admin/forex-admin"
import { errorResponse } from "@/lib/futures/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  if (!(await isAdminRequest())) return unauthorizedResponse()
  try {
    const leads = await listMarketingLeads()
    const day = new Date().toISOString().slice(0, 10)
    return new NextResponse(marketingLeadsCsv(leads), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="leads-kryptobit-${day}.csv"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (e) {
    return errorResponse(e)
  }
}
