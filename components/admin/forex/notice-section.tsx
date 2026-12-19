"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { ErrorNote, Panel, SmallButton, inputCls } from "./ui"

type Notice = { enabled: boolean; title: string; body: string; updatedAt: string }

const fetcher = async (url: string) => {
  const res = await fetch(url, { cache: "no-store" })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || "Não foi possível carregar o aviso")
  return json.notice as Notice
}

export function NoticeSection() {
  const { data, error, mutate } = useSWR<Notice>("/api/admin/notices", fetcher)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [enabled, setEnabled] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!data) return
    setTitle(data.title)
    setBody(data.body)
    setEnabled(data.enabled)
  }, [data])

  const save = async (nextEnabled = enabled) => {
    setSaving(true)
    try {
      const res = await fetch("/api/admin/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled, title, body }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || "Não foi possível salvar")
      setEnabled(nextEnabled)
      await mutate(json.notice, { revalidate: false })
      toast.success(nextEnabled ? "Aviso publicado na tela de trade" : "Aviso removido da tela de trade")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel title="Aviso da tela de trade">
      <ErrorNote error={error} />
      <form
        className="flex flex-col gap-4 p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void save(true)
        }}
      >
        <p className="text-sm leading-relaxed text-term-muted">
          Esse texto aparece em um pop-up quando a pessoa entra na tela de trade. Você pode editar ou remover.
        </p>
        <label className="flex flex-col gap-1.5 text-sm">
          Título
          <input className={inputCls} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          Texto
          <textarea
            className={`${inputCls} min-h-64 py-3 leading-relaxed`}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={4000}
            required
          />
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <SmallButton type="submit" tone="accent" disabled={saving} className="min-h-11">
            {saving ? "Salvando…" : "Publicar aviso"}
          </SmallButton>
          <SmallButton type="button" tone="down" disabled={saving || !enabled} className="min-h-11" onClick={() => void save(false)}>
            Remover aviso
          </SmallButton>
        </div>
        <p className="text-xs text-term-muted">{enabled ? "O aviso está visível." : "O aviso está removido."}</p>
      </form>
    </Panel>
  )
}
