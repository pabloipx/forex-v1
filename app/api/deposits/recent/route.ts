import { createAdminClient, createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: "Nao autorizado" }, { status: 401 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from("deposits")
    .select("id, amount, currency, method, status, created_at, external_id, payment_details")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20)

  if (error) {
    return NextResponse.json({ error: "Nao foi possivel carregar os depositos" }, { status: 500 })
  }

  const deposits = (data ?? []).map((row) => {
    const details = (row.payment_details ?? {}) as Record<string, unknown>
    const symbol = typeof details.currency === "string" ? details.currency : row.method === "pix" ? "BRL" : row.currency || "USD"
    return {
      id: row.id,
      amount: row.amount,
      symbol,
      method: row.method,
      network: typeof details.network === "string" ? details.network : row.method === "pix" ? "PIX" : row.method === "card" ? "Cartão" : "—",
      address: typeof details.wallet_address === "string" ? details.wallet_address : null,
      txid: typeof details.tx_hash === "string" ? details.tx_hash : row.external_id,
      status: row.status,
      created_at: row.created_at,
    }
  })

  return NextResponse.json({ deposits })
}
