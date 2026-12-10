import { NextResponse, type NextRequest } from "next/server"
import { errorResponse, requireUser } from "@/lib/futures/http"
import { AVATAR_MAX_BYTES, removeAvatar, setAvatar } from "@/lib/futures/profile"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser()
    const form = await request.formData().catch(() => null)
    const file = form?.get("file")
    if (!(file instanceof File)) return NextResponse.json({ error: "Envie uma imagem" }, { status: 400 })
    if (file.size > AVATAR_MAX_BYTES) {
      return NextResponse.json({ error: "Imagem muito grande. Máximo 2 MB." }, { status: 400 })
    }
    const profile = await setAvatar(user, new Uint8Array(await file.arrayBuffer()))
    return NextResponse.json({ profile })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE() {
  try {
    const user = await requireUser()
    return NextResponse.json({ profile: await removeAvatar(user) })
  } catch (e) {
    return errorResponse(e)
  }
}
