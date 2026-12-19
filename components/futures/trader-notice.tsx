"use client"

import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type Notice = { enabled: boolean; title: string; body: string; updatedAt: string }

export function TraderNotice() {
  const [notice, setNotice] = useState<Notice | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch("/api/notices/trader", { cache: "no-store" })
      .then((res) => res.json())
      .then((json: { notice?: Notice | null }) => {
        if (cancelled || !json.notice?.enabled) return
        const seen = sessionStorage.getItem(`kb-trader-notice:${json.notice.updatedAt}`)
        if (seen) return
        setNotice(json.notice)
        setOpen(true)
      })
      .catch(() => null)
    return () => {
      cancelled = true
    }
  }, [])

  const close = (next: boolean) => {
    setOpen(next)
    if (!next && notice) sessionStorage.setItem(`kb-trader-notice:${notice.updatedAt}`, "1")
  }

  if (!notice) return null

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[85dvh] gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="border-b border-border px-5 py-4 text-left">
          <DialogTitle className="text-balance text-lg">{notice.title}</DialogTitle>
          <DialogDescription>Departamento de Tecnologia e Segurança da Informação</DialogDescription>
        </DialogHeader>
        <div className="max-h-[58dvh] overflow-y-auto px-5 py-4">
          {notice.body.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index} className="mb-3 text-base leading-relaxed text-foreground last:mb-0">
              {paragraph}
            </p>
          ))}
        </div>
        <div className="border-t border-border px-5 py-4">
          <button
            type="button"
            onClick={() => close(false)}
            className="min-h-11 w-full rounded-md bg-primary px-4 text-base font-medium text-primary-foreground"
          >
            Entendi
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
