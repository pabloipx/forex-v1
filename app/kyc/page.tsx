"use client"

import { useState, useEffect, useRef, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { ExchangeTopbar } from "@/components/deposit/exchange-topbar"
import {
  ArrowLeft,
  Upload,
  Camera,
  CheckCircle,
  Clock,
  XCircle,
  Loader2,
  AlertTriangle,
  Check,
  IdCard,
  ScanFace,
} from "lucide-react"

export default function KYCPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [uploadingFront, setUploadingFront] = useState(false)
  const [uploadingBack, setUploadingBack] = useState(false)
  const [uploadingSelfie, setUploadingSelfie] = useState(false)
  const [kycStatus, setKycStatus] = useState<string>("unverified")
  const [rejectionReason, setRejectionReason] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const [documentFrontPath, setDocumentFrontPath] = useState<string | null>(null)
  const [documentBackPath, setDocumentBackPath] = useState<string | null>(null)
  const [selfiePath, setSelfiePath] = useState<string | null>(null)

  const [documentFrontPreview, setDocumentFrontPreview] = useState<string | null>(null)
  const [documentBackPreview, setDocumentBackPreview] = useState<string | null>(null)
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null)

  const frontInputRef = useRef<HTMLInputElement>(null)
  const backInputRef = useRef<HTMLInputElement>(null)
  const selfieInputRef = useRef<HTMLInputElement>(null)

  const supabase = createClient()

  useEffect(() => {
    checkKYCStatus()
  }, [])

  async function checkKYCStatus() {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push("/auth/login")
        return
      }

      setUserId(user.id)

      const { data: profile } = await supabase.from("profiles").select("kyc_status").eq("id", user.id).single()

      // Check if there are actual documents submitted
      const { data: kycRequests, error: kycError } = await supabase
        .from("kyc_submissions")
        .select("id, status, rejection_reason:review_notes, document_front_url:document_front_path")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)

      // Get the most recent request (if any)
      const kycRequest = kycRequests && kycRequests.length > 0 ? kycRequests[0] : null

      // Determine actual status based on documents existence
      let actualStatus = "unverified"
      
      // Only show "pending" (Em Análise) if there's an actual document uploaded
      if (kycRequest && kycRequest.document_front_url && kycRequest.document_front_url.trim() !== "") {
        // Documents exist - use the request status
        actualStatus = kycRequest.status || "pending"
        
        if (kycRequest.status === "rejected" && kycRequest.rejection_reason) {
          setRejectionReason(kycRequest.rejection_reason)
        }
      } else if (profile?.kyc_status === "approved") {
        // Already approved (legacy)
        actualStatus = "approved"
      } else {
        // No documents or empty URL - always show unverified
        actualStatus = "unverified"
      }

      setKycStatus(actualStatus)
    } catch (error) {
      console.error("Error checking KYC status:", error)
      setKycStatus("unverified")
    } finally {
      setLoading(false)
    }
  }

  // Comprime/redimensiona a imagem no navegador para evitar arquivos gigantes
  // (fotos de celular podem ter 5-10MB, o que estoura o limite de upload do servidor).
  async function compressImage(file: File): Promise<Blob> {
    // Se não for imagem, retorna o arquivo original
    if (!file.type.startsWith("image/")) return file

    return new Promise((resolve) => {
      const img = document.createElement("img")
      const objectUrl = URL.createObjectURL(file)

      img.onload = () => {
        URL.revokeObjectURL(objectUrl)
        const maxDimension = 1600
        let { width, height } = img

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width)
            width = maxDimension
          } else {
            width = Math.round((width * maxDimension) / height)
            height = maxDimension
          }
        }

        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          resolve(file)
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        canvas.toBlob(
          (blob) => resolve(blob || file),
          "image/jpeg",
          0.8,
        )
      }

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl)
        resolve(file)
      }

      img.src = objectUrl
    })
  }

  async function uploadFile(type: "front" | "back" | "selfie", file: File) {
    if (!userId) return

    if (type === "front") setUploadingFront(true)
    else if (type === "back") setUploadingBack(true)
    else setUploadingSelfie(true)

    try {
      const reader = new FileReader()
      reader.onloadend = () => {
        const preview = reader.result as string
        if (type === "front") setDocumentFrontPreview(preview)
        else if (type === "back") setDocumentBackPreview(preview)
        else setSelfiePreview(preview)
      }
      reader.readAsDataURL(file)

      // Comprime a imagem antes de enviar
      const compressed = await compressImage(file)

      const typeKey = type === "front" ? "document_front" : type === "back" ? "document_back" : "selfie"
      const fileName = `${userId}/${typeKey}_${Date.now()}.jpg`

      // Upload direto do navegador para o Supabase Storage (contorna o limite
      // de tamanho de corpo das rotas de API do servidor).
      const { data, error: uploadError } = await supabase.storage
        .from("kyc-documents")
        .upload(fileName, compressed, {
          contentType: "image/jpeg",
          upsert: false,
        })

      if (uploadError) {
        throw new Error(uploadError.message || "Erro ao fazer upload")
      }

      const path = data.path

      if (type === "front") setDocumentFrontPath(path)
      else if (type === "back") setDocumentBackPath(path)
      else setSelfiePath(path)

      setError(null)
    } catch (err: any) {
      console.error("Upload error:", err)
      setError(err.message)
    } finally {
      if (type === "front") setUploadingFront(false)
      else if (type === "back") setUploadingBack(false)
      else setUploadingSelfie(false)
    }
  }

  async function handleSubmit() {
    if (!documentFrontPath || !documentBackPath || !selfiePath || !userId) {
      setError("Por favor, envie todos os documentos necessários")
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const response = await fetch("/api/kyc/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          documentFrontPath,
          documentBackPath,
          selfiePath,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Erro ao enviar documentos")
      }

      setKycStatus("pending")
      setSuccess(true)
    } catch (err: any) {
      console.error("Submit error:", err)
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const uploadedCount = [documentFrontPath, documentBackPath, selfiePath].filter(Boolean).length
  const allUploaded = uploadedCount === 3

  if (loading) {
    return (
      <KycShell onBack={() => router.back()}>
        <div className="flex h-[50vh] items-center justify-center" role="status" aria-label="Carregando">
          <Loader2 className="h-8 w-8 animate-spin text-[#2190ff]" />
        </div>
      </KycShell>
    )
  }

  if (kycStatus === "approved") {
    return (
      <KycShell onBack={() => router.back()}>
        <section className="flex flex-col items-center gap-4 rounded-xl border border-[#e6e8eb] bg-[#f7f8fa] px-6 py-10 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#16a34a]/10 text-[#16a34a]">
            <CheckCircle className="h-8 w-8" aria-hidden="true" />
          </span>
          <h2 className="text-2xl font-bold">Conta verificada</h2>
          <p className="max-w-md text-sm leading-relaxed text-[#81858c]">
            Sua identidade foi confirmada. Saques e os demais recursos da conta estão liberados.
          </p>
          <div className="mt-2 flex w-full max-w-sm flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => router.push("/withdraw")}
              className="flex h-11 flex-1 items-center justify-center rounded-lg bg-[#121214] text-sm font-semibold text-white hover:opacity-90"
            >
              Sacar
            </button>
            <button
              type="button"
              onClick={() => router.push("/futures")}
              className="flex h-11 flex-1 items-center justify-center rounded-lg border border-[#e6e8eb] bg-white text-sm font-semibold hover:bg-[#f7f8fa]"
            >
              Ir para o trading
            </button>
          </div>
        </section>
      </KycShell>
    )
  }

  return (
    <KycShell onBack={() => router.back()}>
      <div className="flex flex-col gap-6">
        {success && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-[#16a34a]/30 bg-[#16a34a]/5 px-4 py-6 text-center">
            <CheckCircle className="h-10 w-10 text-[#16a34a]" aria-hidden="true" />
            <p className="font-semibold text-[#16a34a]">Documentos enviados com sucesso</p>
            <p className="text-sm text-[#81858c]">A análise leva até 24 horas.</p>
          </div>
        )}

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-xl bg-[#dc2626]/10 px-4 py-3 text-sm text-[#dc2626]">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}

        <section className="rounded-xl border border-[#e6e8eb] bg-white p-5">
          <h2 className="text-sm font-semibold">Status da verificação</h2>
          {kycStatus === "pending" && (
            <div className="mt-4 flex flex-col items-center gap-2 py-4 text-center">
              <Clock className="h-10 w-10 text-[#c2410c]" aria-hidden="true" />
              <p className="font-semibold">Em análise</p>
              <p className="max-w-md text-sm leading-relaxed text-[#81858c]">
                Seus documentos foram enviados e estão sendo analisados. A aprovação leva até 24 horas.
              </p>
            </div>
          )}
          {kycStatus === "rejected" && (
            <div className="mt-4 flex flex-col items-center gap-2 py-4 text-center">
              <XCircle className="h-10 w-10 text-[#dc2626]" aria-hidden="true" />
              <p className="font-semibold text-[#dc2626]">Verificação recusada</p>
              {rejectionReason && <p className="text-sm text-[#81858c]">{`Motivo: ${rejectionReason}`}</p>}
              <p className="text-sm text-[#81858c]">Envie novos documentos para tentar de novo.</p>
            </div>
          )}
          {kycStatus === "unverified" && (
            <div className="mt-4 flex flex-col items-center gap-2 py-4 text-center">
              <AlertTriangle className="h-10 w-10 text-[#2190ff]" aria-hidden="true" />
              <p className="font-semibold">Aguardando documentos</p>
              <p className="max-w-md text-sm leading-relaxed text-[#81858c]">
                Para sacar, envie a frente e o verso do documento e uma selfie com ele.
              </p>
            </div>
          )}
        </section>

        {/* Upload Form - Show only if unverified or rejected (not when pending/in analysis) */}
        {(kycStatus === "unverified" || kycStatus === "rejected") && !success && (
          <>
            {/* Inputs de arquivo ocultos, acionados pelos cards abaixo */}
            <input
              ref={frontInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) uploadFile("front", file)
              }}
            />
            <input
              ref={backInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) uploadFile("back", file)
              }}
            />
            <input
              ref={selfieInputRef}
              type="file"
              accept="image/*"
              capture="user"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) uploadFile("selfie", file)
              }}
            />

            <DocumentStep
              step={1}
              icon={<IdCard className="h-5 w-5" />}
              title="Frente do Documento"
              description="RG, CNH ou Passaporte. Foto nítida, sem reflexos e com todas as bordas visíveis."
              actionLabel="Tirar foto ou escolher arquivo"
              alt="Frente do documento"
              preview={documentFrontPreview}
              uploaded={!!documentFrontPath}
              uploading={uploadingFront}
              onPick={() => frontInputRef.current?.click()}
            />

            <DocumentStep
              step={2}
              icon={<IdCard className="h-5 w-5" />}
              title="Verso do Documento"
              description="Parte de trás do mesmo documento enviado acima."
              actionLabel="Tirar foto ou escolher arquivo"
              alt="Verso do documento"
              preview={documentBackPreview}
              uploaded={!!documentBackPath}
              uploading={uploadingBack}
              onPick={() => backInputRef.current?.click()}
            />

            <DocumentStep
              step={3}
              icon={<ScanFace className="h-5 w-5" />}
              title="Selfie com Documento"
              description="Tire uma foto segurando o documento ao lado do rosto, em local bem iluminado."
              actionLabel="Tirar selfie"
              alt="Selfie com documento"
              preview={selfiePreview}
              uploaded={!!selfiePath}
              uploading={uploadingSelfie}
              onPick={() => selfieInputRef.current?.click()}
            />

            {/* Barra de envio fixa no rodapé com contador e progresso */}
            <div className="sticky bottom-0 -mx-4 border-t border-[#f0f1f3] bg-white/95 px-4 py-4 backdrop-blur sm:-mx-8 sm:px-8">
              <div className="flex items-center justify-between">
                <span className="text-sm text-[#81858c]">{`${uploadedCount}/3 documentos enviados`}</span>
                <div className="flex gap-1.5">
                  {[documentFrontPath, documentBackPath, selfiePath].map((p, i) => (
                    <span
                      key={i}
                      className={`h-1.5 w-8 rounded-full ${p ? "bg-[#121214]" : "bg-[#e6e8eb]"}`}
                    />
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || !allUploaded}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#121214] text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40"
              >
                {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" aria-hidden="true" />}
                {submitting
                  ? "Enviando..."
                  : allUploaded
                    ? "Enviar documentos"
                    : `Envie os ${3 - uploadedCount} documentos restantes`}
              </button>
            </div>
          </>
        )}
      </div>
    </KycShell>
  )
}

function KycShell({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-white font-sans text-[#121214]">
      <ExchangeTopbar />
      <header className="border-b border-[#f0f1f3] bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-5 sm:px-8">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e8eb] text-[#121214] transition-colors hover:bg-[#f7f8fa]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <h1 className="text-balance text-2xl font-bold tracking-tight sm:text-3xl">Verificação de conta</h1>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-8">{children}</main>
    </div>
  )
}

function DocumentStep({
  step,
  icon,
  title,
  description,
  actionLabel,
  alt,
  preview,
  uploaded,
  uploading,
  onPick,
}: {
  step: number
  icon: ReactNode
  title: string
  description: string
  actionLabel: string
  alt: string
  preview: string | null
  uploaded: boolean
  uploading: boolean
  onPick: () => void
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#e6e8eb] bg-white">
      <div className="flex items-start gap-3 p-4 pb-3">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-medium ${
            uploaded ? "bg-[#121214] text-white" : "bg-[#f3f5f7] text-[#81858c]"
          }`}
        >
          {uploaded ? <Check className="h-4 w-4" aria-hidden="true" /> : step}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[#81858c]">{icon}</span>
            <h3 className="font-semibold leading-tight">{title}</h3>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-[#81858c] text-pretty">{description}</p>
        </div>
      </div>

      <div className="px-4 pb-4">
        {preview ? (
          <div className="relative overflow-hidden rounded-xl border border-[#e6e8eb]">
            <img src={preview} alt={alt} className="h-48 w-full object-cover" />
            <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#121214] px-2.5 py-1 text-xs font-medium text-white">
              <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Enviado
            </span>
            <button
              type="button"
              onClick={onPick}
              disabled={uploading}
              className="absolute bottom-3 right-3 h-9 rounded-lg bg-white px-3 text-sm font-medium text-[#121214] hover:bg-[#f7f8fa] disabled:opacity-50"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Trocar"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onPick}
            disabled={uploading}
            className="group flex w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#e6e8eb] bg-[#f7f8fa] py-8 transition-colors hover:border-[#2190ff] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-8 w-8 animate-spin text-[#2190ff]" />
            ) : (
              <>
                <span className="rounded-full bg-white p-3 text-[#121214] ring-1 ring-[#e6e8eb]">
                  <Camera className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium">{actionLabel}</span>
                <span className="text-xs text-[#81858c]">Formatos aceitos: JPG, PNG, WEBP</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  )
}
