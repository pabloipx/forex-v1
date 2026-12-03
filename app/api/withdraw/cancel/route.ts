import { NextResponse } from "next/server"
import { z } from "zod"
import { createAdminClient, createClient as createServerClient } from "@/lib/supabase/server"

const bodySchema = z.object({ id: z.string().uuid() })

/**
 * Cancelamento de saque pelo próprio cliente. A função user_cancel_withdrawal trava a linha,
 * confere dono e status "pending" e devolve o valor no mesmo passo, então um clique repetido
 * (ou um cancelamento disputando com a aprovação do admin) nunca devolve duas vezes.
 */
export async function POST(request: Request) {
  const supabaseAuth = await createServerClient()
  const {
    data: { user },
  } = await supabaseAuth.auth.getUser()
  if (!user) return NextResponse.json({ error: "Nao autenticado" }, { status: 401 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Saque invalido" }, { status: 400 })

  const admin = createAdminClient()
  const { data: newBalance, error } = await admin.rpc("user_cancel_withdrawal", {
    p_id: parsed.data.id,
    p_user_id: user.id,
  })

  if (error) {
    const pendingOnly = error.message.includes("pendentes")
    return NextResponse.json(
      {
        error: pendingOnly
          ? "Este saque já foi processado e não pode mais ser cancelado."
          : error.message.includes("nao encontrado")
            ? "Saque não encontrado."
            : "Não foi possível cancelar o saque.",
      },
      { status: pendingOnly ? 409 : 400 },
    )
  }

  return NextResponse.json({ success: true, newBalance: Number(newBalance) })
}
