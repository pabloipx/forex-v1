"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Badge, DataTable, ErrorNote, Panel, SmallButton, inputCls, td } from "./ui"
import { adminAction, dateTime, refreshAdmin, signedUsd, usd, useAdminView } from "./use-admin"
import { cn } from "@/lib/utils"

interface PositionRow {
  id: string
  user_id: string
  email: string
  symbol: string
  side: "long" | "short"
  qty: number
  entry_price: number
  mark: number | null
  leverage: number
  margin: number
  liquidation_price: number | null
  take_profit: number | null
  stop_loss: number | null
  stop_gain_pct?: number | null
  stop_loss_pct?: number | null
  source?: "manual" | "robo" | "sistema"
  upnl: number
  notional: number
  is_demo: boolean
  opened_at: string
}

interface OrderRow {
  id: string
  user_id: string
  email: string
  symbol: string
  side: "buy" | "sell"
  order_type: string
  price: number | null
  trigger_price: number | null
  qty: number
  leverage: number
  reserved_margin: number
  is_demo: boolean
  created_at: string
}

type Account = "all" | "real" | "demo"

function pctText(value: number | null | undefined) {
  return value == null || !Number.isFinite(Number(value)) ? "" : String(value)
}

function parsePct(value: string) {
  const trimmed = value.trim().replace(",", ".")
  if (!trimmed) return null
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : Number.NaN
}

function CloseEditor({
  p,
  busy,
  onSave,
  onClose,
}: {
  p: PositionRow
  busy: boolean
  onSave: (gain: number | null, loss: number | null) => void
  onClose: () => void
}) {
  const [gain, setGain] = useState(pctText(p.stop_gain_pct))
  const [loss, setLoss] = useState(pctText(p.stop_loss_pct))

  const save = () => {
    const nextGain = parsePct(gain)
    const nextLoss = parsePct(loss)
    if (Number.isNaN(nextGain) || Number.isNaN(nextLoss)) {
      toast.error("Use um número no STOP GAIN e no STOP LOSS.")
      return
    }
    onSave(nextGain, nextLoss)
  }

  return (
    <form
      className="flex min-w-[16rem] flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 font-sans text-[11px] text-term-muted">
          STOP GAIN
          <input
            inputMode="decimal"
            value={gain}
            onChange={(e) => setGain(e.target.value)}
            placeholder="50"
            aria-label={`STOP GAIN de ${p.symbol}`}
            className="h-11 rounded-md border border-term-line bg-term-bg px-2 font-mono text-base text-long outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1 font-sans text-[11px] text-term-muted">
          STOP LOSS
          <input
            inputMode="decimal"
            value={loss}
            onChange={(e) => setLoss(e.target.value)}
            placeholder="50"
            aria-label={`STOP LOSS de ${p.symbol}`}
            className="h-11 rounded-md border border-term-line bg-term-bg px-2 font-mono text-base text-short outline-none focus:border-primary"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="submit" disabled={busy} className="h-11 rounded-md bg-primary px-3 font-sans text-sm font-semibold text-primary-foreground disabled:opacity-50">
          Salvar
        </button>
        <button type="button" disabled={busy} onClick={onClose} className="h-11 rounded-md bg-short/15 px-3 font-sans text-sm font-semibold text-short disabled:opacity-50">
          Fechar agora
        </button>
      </div>
    </form>
  )
}

function AccountFilter({ value, onChange }: { value: Account; onChange: (v: Account) => void }) {
  return (
    <div role="radiogroup" aria-label="Conta" className="flex gap-1">
      {(["all", "real", "demo"] as const).map((k) => (
        <button
          key={k}
          role="radio"
          aria-checked={value === k}
          onClick={() => onChange(k)}
          className={cn("rounded px-2 py-1 text-xs", value === k ? "bg-term-line text-term-text" : "text-term-muted hover:text-term-text")}
        >
          {k === "all" ? "Todas" : k === "real" ? "Real" : "Demo"}
        </button>
      ))}
    </div>
  )
}

export function PositionsSection() {
  const positions = useAdminView<PositionRow[]>("positions", 2000)
  const orders = useAdminView<OrderRow[]>("orders", 4000)
  const [account, setAccount] = useState<Account>("real")
  const [query, setQuery] = useState("")
  const [busy, setBusy] = useState<string | null>(null)

  const match = (r: { is_demo: boolean; email: string; symbol: string }) =>
    (account === "all" || (account === "demo") === r.is_demo) &&
    (!query || r.email.toLowerCase().includes(query.toLowerCase()) || r.symbol.toLowerCase().includes(query.toLowerCase()))

  const run = async (id: string, body: Record<string, unknown>, ok: string) => {
    setBusy(id)
    try {
      await adminAction(body)
      await refreshAdmin("positions", "orders", "overview")
      toast.success(ok)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const pos = (positions.data ?? []).filter(match)
  const ord = (orders.data ?? []).filter(match)
  const totalUpnl = pos.reduce((s, p) => s + p.upnl, 0)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          placeholder="Filtrar por e-mail ou mercado"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={cn(inputCls, "max-w-xs font-sans")}
          aria-label="Filtrar posições"
        />
        <AccountFilter value={account} onChange={setAccount} />
      </div>

      <Panel
        title={`Posições abertas (${pos.length})`}
        action={
          <span className={cn("font-mono text-xs", totalUpnl >= 0 ? "text-long" : "text-short")}>PnL clientes {signedUsd(totalUpnl)}</span>
        }
      >
        <ErrorNote error={positions.error} />
        <div className="flex flex-col gap-3 p-3 md:hidden">
          {pos.length === 0 && <p className="py-8 text-center text-xs text-term-muted">Nenhuma posição aberta.</p>}
          {pos.map((p) => (
            <article key={p.id} className="flex flex-col gap-3 rounded-lg border border-term-line bg-term-bg/40 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-sans text-sm font-semibold text-term-text">{p.email}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 font-sans text-xs">
                    <span className="font-semibold">{p.symbol}</span>
                    <Badge tone={p.side === "long" ? "up" : "down"}>
                      {p.side === "long" ? "Long" : "Short"} {p.leverage}x
                    </Badge>
                    {p.source === "robo" && <Badge tone="accent">Robô</Badge>}
                    {p.is_demo && <Badge>demo</Badge>}
                  </p>
                </div>
                <span className={cn("font-mono text-sm font-semibold", p.upnl >= 0 ? "text-long" : "text-short")}>{signedUsd(p.upnl)}</span>
              </div>
              <p className="font-sans text-[11px] leading-relaxed text-term-muted">
                O aluno não fecha esta operação. Você ajusta o STOP GAIN e o STOP LOSS, ou fecha agora.
              </p>
              <CloseEditor
                p={p}
                busy={busy === p.id}
                onSave={(stopGainPercent, stopLossPercent) =>
                  run(
                    p.id,
                    { action: "set_position_stops", userId: p.user_id, positionId: p.id, stopGainPercent, stopLossPercent },
                    `Fechamento de ${p.symbol} atualizado`,
                  )
                }
                onClose={() => run(p.id, { action: "close_position", userId: p.user_id, positionId: p.id }, `Posição ${p.symbol} fechada a mercado`)}
              />
            </article>
          ))}
        </div>
        <div className="hidden md:block">
        <DataTable
          head={["Cliente", "STOP GAIN / STOP LOSS", "Mercado", "Lado", "PnL", "Qtd", "Entrada", "Marca", "Liq.", "TP / SL", "Margem", "Nocional", "Aberta"]}
          empty={pos.length === 0 && "Nenhuma posição aberta."}
        >
          {pos.map((p) => (
            <tr key={p.id} className="border-b border-term-line/60 last:border-0">
              <td className={cn(td, "font-sans")}>
                {p.email} {p.is_demo && <Badge>demo</Badge>} {p.source === "robo" && <Badge tone="accent">Robô</Badge>}
              </td>
              <td className={td}>
                <CloseEditor
                  p={p}
                  busy={busy === p.id}
                  onSave={(stopGainPercent, stopLossPercent) =>
                    run(
                      p.id,
                      { action: "set_position_stops", userId: p.user_id, positionId: p.id, stopGainPercent, stopLossPercent },
                      `Fechamento de ${p.symbol} atualizado`,
                    )
                  }
                  onClose={() => run(p.id, { action: "close_position", userId: p.user_id, positionId: p.id }, `Posição ${p.symbol} fechada a mercado`)}
                />
              </td>
              <td className={cn(td, "font-sans font-semibold")}>{p.symbol}</td>
              <td className={td}>
                <Badge tone={p.side === "long" ? "up" : "down"}>
                  {p.side === "long" ? "Long" : "Short"} {p.leverage}x
                </Badge>
              </td>
              <td className={cn(td, p.upnl >= 0 ? "text-long" : "text-short")}>{signedUsd(p.upnl)}</td>
              <td className={td}>{p.qty}</td>
              <td className={td}>{p.entry_price}</td>
              <td className={td}>{p.mark ?? "—"}</td>
              <td className={cn(td, "text-primary")}>{p.liquidation_price ? Number(p.liquidation_price).toPrecision(6) : "—"}</td>
              <td className={td}>
                <span className="text-long">{p.take_profit ?? "—"}</span> / <span className="text-short">{p.stop_loss ?? "—"}</span>
              </td>
              <td className={td}>{usd(Number(p.margin))}</td>
              <td className={td}>{usd(p.notional, 0)}</td>
              <td className={cn(td, "text-term-muted")}>{dateTime(p.opened_at)}</td>
            </tr>
          ))}
        </DataTable>
        </div>
      </Panel>

      <Panel title={`Ordens pendentes (${ord.length})`}>
        <ErrorNote error={orders.error} />
        <DataTable
          head={["Cliente", "Mercado", "Lado", "Tipo", "Preço / gatilho", "Qtd", "Alav.", "Margem reservada", "Criada", ""]}
          empty={ord.length === 0 && "Nenhuma ordem pendente."}
        >
          {ord.map((o) => (
            <tr key={o.id} className="border-b border-term-line/60 last:border-0">
              <td className={cn(td, "font-sans")}>
                {o.email} {o.is_demo && <Badge>demo</Badge>}
              </td>
              <td className={cn(td, "font-sans font-semibold")}>{o.symbol}</td>
              <td className={td}>
                <Badge tone={o.side === "buy" ? "up" : "down"}>{o.side === "buy" ? "Compra" : "Venda"}</Badge>
              </td>
              <td className={cn(td, "font-sans")}>{o.order_type === "limit" ? "Limitada" : o.order_type === "conditional" ? "Condicional" : "Mercado"}</td>
              <td className={td}>{o.price ?? o.trigger_price ?? "—"}</td>
              <td className={td}>{o.qty}</td>
              <td className={td}>{o.leverage}x</td>
              <td className={td}>{usd(Number(o.reserved_margin))}</td>
              <td className={cn(td, "text-term-muted")}>{dateTime(o.created_at)}</td>
              <td className={td}>
                <SmallButton
                  disabled={busy === o.id}
                  onClick={() => run(o.id, { action: "cancel_order", userId: o.user_id, orderId: o.id }, "Ordem cancelada")}
                >
                  Cancelar
                </SmallButton>
              </td>
            </tr>
          ))}
        </DataTable>
      </Panel>
    </div>
  )
}
