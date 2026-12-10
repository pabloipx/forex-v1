"use client"

import { useRef, type ChangeEvent } from "react"
import { Camera, Loader2 } from "lucide-react"
import { toast } from "sonner"

const OUTPUT_SIZE = 512

// Fotos de celular passam fácil de 2 MB: a imagem é recortada em quadrado e reduzida no próprio
// aparelho antes do envio, então o upload é pequeno e o servidor sempre recebe um JPEG.
async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  const side = Math.min(bitmap.width, bitmap.height)
  const size = Math.min(OUTPUT_SIZE, side)
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("canvas indisponível")
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, size, size)
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("falha ao converter"))), "image/jpeg", 0.9),
  )
}

export function ProfileAvatar({
  src,
  initials,
  busy,
  disabled,
  onPick,
}: {
  src: string | null
  initials: string
  busy: boolean
  disabled?: boolean
  onPick: (image: Blob) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      onPick(await toSquareJpeg(file))
    } catch {
      toast.error("Não foi possível ler esta imagem. Use PNG, JPG ou WEBP.")
    }
  }

  return (
    <div className="relative size-20 shrink-0 md:size-24">
      {src ? (
        <img src={src} alt="Sua foto de perfil" className="size-full rounded-full border border-[#e6e8eb] object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-full items-center justify-center rounded-full bg-[#121214] text-2xl font-bold text-white"
        >
          {initials}
        </span>
      )}
      {busy && (
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70" role="status" aria-label="Enviando foto">
          <Loader2 className="size-6 animate-spin text-[#121214]" aria-hidden="true" />
        </span>
      )}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy || disabled}
        aria-label={src ? "Trocar foto de perfil" : "Adicionar foto de perfil"}
        className="absolute -bottom-2 -right-2 flex size-11 items-center justify-center rounded-full disabled:opacity-50"
      >
        <span className="flex size-8 items-center justify-center rounded-full border-2 border-white bg-[#2190ff] text-white">
          <Camera className="size-4" aria-hidden="true" />
        </span>
      </button>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pick} />
    </div>
  )
}
