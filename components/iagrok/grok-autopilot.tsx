"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import Image from "next/image"
import Link from "next/link"
import useSWR from "swr"
import { Eye, EyeOff } from "lucide-react"

type GrokStatus = { running: boolean; account: "demo" | "real"; focus: string | null; lastMessage: string | null }
type Zone = "chart" | "chartbar" | "book" | "order" | "submit" | "account" | "any"
type Target = { x: number; y: number; rect?: DOMRect; drag?: { x: number; y: number } }
type ExecRequest = { side: "buy" | "sell"; text: string }

/** Cada cursor é um "agente" do robô e prefere uma região da tela. */
const AGENTS: { name: string; color: string; zones: Zone[] }[] = [
  { name: "Execução", color: "#2563eb", zones: ["submit", "order"] },
  { name: "Gráfico", color: "#15803d", zones: ["chart", "chart", "chartbar"] },
  { name: "Livro", color: "#0e7490", zones: ["book"] },
  { name: "Risco", color: "#dc2626", zones: ["order", "account"] },
  { name: "Timing", color: "#c2410c", zones: ["chartbar", "chart"] },
  { name: "Scanner", color: "#7c3aed", zones: ["any", "book", "chart"] },
  { name: "Posições", color: "#be185d", zones: ["account", "any"] },
  { name: "Grok", color: "#0b0d12", zones: ["any", "chart", "submit"] },
]

const SECTION = {
  chart: 'section[aria-label="Gráfico"]',
  book: 'section[aria-label="Livro de ofertas"]',
  order: 'section[aria-label="Enviar ordem"]',
  account: 'section[aria-label="Conta"]',
} as const
const CLICKABLE = 'button, [role="tab"], [role="radio"], input, a'
const EASE = "cubic-bezier(0.45, 0.05, 0.2, 1)"

const rand = (min: number, max: number) => min + Math.random() * (max - min)
const sample = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]

/** Ponto dentro do elemento que está realmente visível (não coberto nem cortado por rolagem). */
function visiblePoint(el: Element): Target | null {
  const rect = el.getBoundingClientRect()
  if (rect.width < 10 || rect.height < 10) return null
  const x = rect.left + rect.width * rand(0.3, 0.7)
  const y = rect.top + rect.height / 2
  if (x < 4 || y < 4 || x > window.innerWidth - 4 || y > window.innerHeight - 4) return null
  const top = document.elementFromPoint(x, y)
  if (!top || !(top === el || el.contains(top))) return null
  return { x, y, rect }
}

function pickTarget(root: HTMLElement, zone: Zone, side?: "buy" | "sell"): Target | null {
  if (zone === "chart") {
    const chart = root.querySelector(SECTION.chart)
    if (!chart) return null
    const r = chart.getBoundingClientRect()
    const x = r.left + r.width * rand(0.15, 0.7)
    const y = r.top + r.height * rand(0.3, 0.75)
    const top = document.elementFromPoint(x, y)
    if (!top || !chart.contains(top)) return null
    const dx = rand(60, Math.max(80, r.width * 0.3)) * (Math.random() < 0.5 ? -1 : 1)
    const x2 = Math.min(r.right - 70, Math.max(r.left + 50, x + dx))
    return { x, y, drag: { x: x2, y: Math.min(r.bottom - 40, Math.max(r.top + 60, y + rand(-30, 30))) } }
  }

  const scope =
    zone === "any" ? root.querySelector("main") : root.querySelector(SECTION[zone === "chartbar" ? "chart" : zone === "submit" ? "order" : zone])
  if (!scope) return null
  let items = Array.from(scope.querySelectorAll(CLICKABLE))
  if (zone === "submit") {
    const wanted = side === "sell" ? /Vender/ : side === "buy" ? /Comprar/ : /Comprar|Vender/
    items = items.filter((el) => wanted.test(el.textContent ?? ""))
  }
  for (let tries = 0; tries < 8 && items.length; tries++) {
    const point = visiblePoint(sample(items))
    if (point) return point
  }
  return null
}

function CursorLayer({ rootRef, lastMessage }: { rootRef: RefObject<HTMLDivElement | null>; lastMessage: string | null }) {
  const layerRef = useRef<HTMLDivElement>(null)
  const execRef = useRef<ExecRequest | null>(null)
  const seenMessage = useRef(lastMessage)

  // Quando o robô de verdade abre uma posição, o cursor "Execução" vai até o botão correspondente.
  useEffect(() => {
    if (!lastMessage || lastMessage === seenMessage.current) return
    seenMessage.current = lastMessage
    const m = /^(Comprou|Vendeu)\s+(\S+)/.exec(lastMessage)
    if (m) execRef.current = { side: m[1] === "Comprou" ? "buy" : "sell", text: `${m[1]} ${m[2].replace(/USDT$/, "/USDT")}` }
  }, [lastMessage])

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    // Com "reduzir movimento" ligado no aparelho os cursores continuam aparecendo (antes sumiam por
    // completo), mas trocam de lugar com um fade em vez de deslizar e os efeitos só mudam de opacidade.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const cursors = Array.from(layer.querySelectorAll<HTMLElement>("[data-gk-cursor]"))
    const count = window.innerWidth < 900 ? 5 : cursors.length
    let alive = true
    const timers = new Set<number>()
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id)
        fn()
      }, ms)
      timers.add(id)
    }
    const sleep = (ms: number) => new Promise<void>((resolve) => later(resolve, ms))

    const fx = (style: Partial<CSSStyleDeclaration>, ttl: number) => {
      const node = document.createElement("div")
      node.dataset.gkFx = ""
      Object.assign(node.style, { position: "absolute", pointerEvents: "none" }, style)
      layer.appendChild(node)
      later(() => node.remove(), ttl)
      return node
    }
    const place = (el: HTMLElement, x: number, y: number, ms: number, ease = EASE) => {
      el.style.transition = ms ? `transform ${ms}ms ${ease}` : "none"
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`
    }
    const jump = async (el: HTMLElement, x: number, y: number) => {
      el.style.transition = "opacity 200ms ease"
      el.style.opacity = "0"
      await sleep(220)
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`
      el.style.opacity = "1"
      await sleep(240)
    }
    const press = (el: HTMLElement, on: boolean) => {
      const arrow = el.firstElementChild as HTMLElement | null
      if (arrow) arrow.style.transform = on ? "scale(0.78)" : "scale(1)"
    }
    const ripple = (x: number, y: number, color: string) =>
      fx({ left: `${x - 22}px`, top: `${y - 22}px`, width: "44px", height: "44px", borderRadius: "9999px", border: `2px solid ${color}` }, 560).animate(
        reduced
          ? [{ opacity: 0.8 }, { opacity: 0 }]
          : [
              { transform: "scale(0.25)", opacity: 0.8 },
              { transform: "scale(1)", opacity: 0 },
            ],
        { duration: 520, easing: "ease-out", fill: "forwards" },
      )
    const flash = (r: DOMRect, color: string) =>
      fx(
        {
          left: `${r.left - 2}px`,
          top: `${r.top - 2}px`,
          width: `${r.width + 4}px`,
          height: `${r.height + 4}px`,
          borderRadius: "6px",
          boxShadow: `0 0 0 2px ${color}`,
          background: `${color}22`,
        },
        760,
      ).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 720, easing: "ease-out", fill: "forwards" })
    const bubble = (x: number, y: number, text: string, color: string) => {
      const node = fx(
        {
          left: `${Math.min(window.innerWidth - 190, Math.max(8, x - 80))}px`,
          top: `${Math.max(8, y - 44)}px`,
          padding: "5px 10px",
          borderRadius: "9999px",
          background: color,
          color: "#ffffff",
          fontSize: "12px",
          fontWeight: "700",
          whiteSpace: "nowrap",
          boxShadow: "0 6px 18px rgba(0,0,0,0.3)",
        },
        2600,
      )
      node.textContent = text
      const shift = reduced ? 0 : 1
      node.animate(
        [
          { transform: `translateY(${8 * shift}px)`, opacity: 0 },
          { transform: "translateY(0)", opacity: 1, offset: 0.12 },
          { transform: "translateY(0)", opacity: 1, offset: 0.85 },
          { transform: `translateY(${-6 * shift}px)`, opacity: 0 },
        ],
        { duration: 2500, fill: "forwards" },
      )
    }
    const dragBand = (x1: number, x2: number, y: number, color: string, ms: number) => {
      const node = fx(
        {
          left: `${Math.min(x1, x2)}px`,
          top: `${y - 18}px`,
          width: `${Math.abs(x2 - x1)}px`,
          height: "36px",
          borderRadius: "4px",
          background: `${color}24`,
          boxShadow: `inset 0 0 0 1px ${color}`,
          transformOrigin: x2 >= x1 ? "left center" : "right center",
        },
        ms + 480,
      )
      if (!reduced) node.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: ms, easing: "linear", fill: "forwards" })
      later(() => node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: "forwards" }), ms + 60)
    }

    const run = async (i: number) => {
      const agent = AGENTS[i]
      const el = cursors[i]
      let x = rand(40, window.innerWidth - 120)
      let y = rand(70, window.innerHeight - 80)
      place(el, x, y, 0)
      await sleep(150 + i * 240)
      el.style.opacity = "1"

      while (alive) {
        const root = rootRef.current
        if (document.hidden || !root) {
          await sleep(1000)
          continue
        }
        const exec = i === 0 ? execRef.current : null
        if (exec) execRef.current = null
        const target = pickTarget(root, exec ? "submit" : sample(agent.zones), exec?.side) ?? pickTarget(root, "any")
        if (!target) {
          await sleep(900)
          continue
        }

        if (reduced) {
          await jump(el, target.x, target.y)
        } else {
          const travel = Math.min(1300, Math.max(420, Math.hypot(target.x - x, target.y - y) * 1.6))
          place(el, target.x, target.y, travel)
          await sleep(travel + 60)
        }
        x = target.x
        y = target.y
        if (!alive) break

        if (target.drag) {
          const ms = reduced ? 500 : rand(700, 1200)
          press(el, true)
          dragBand(x, target.drag.x, y, agent.color, ms)
          if (reduced) {
            await jump(el, target.drag.x, target.drag.y)
          } else {
            place(el, target.drag.x, target.drag.y, ms, "linear")
            await sleep(ms + 80)
          }
          x = target.drag.x
          y = target.drag.y
          press(el, false)
        } else {
          press(el, true)
          ripple(x, y, agent.color)
          if (target.rect) flash(target.rect, agent.color)
          if (exec) bubble(x, y, exec.text, agent.color)
          await sleep(150)
          press(el, false)
        }
        await sleep(reduced ? rand(1200, 2600) : rand(350, 1400))
      }
    }
    for (let i = 0; i < count; i++) run(i)

    return () => {
      alive = false
      timers.forEach((id) => window.clearTimeout(id))
      layer.querySelectorAll("[data-gk-fx]").forEach((n) => n.remove())
      cursors.forEach((c) => (c.style.opacity = "0"))
    }
  }, [rootRef])

  return (
    // Camada só visual: pointer-events desligado, então os cursores nunca clicam de verdade em nada.
    <div ref={layerRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 overflow-hidden phone-portrait:hidden">
      {AGENTS.map((a) => (
        <div key={a.name} data-gk-cursor="" className="absolute left-0 top-0 will-change-transform" style={{ opacity: 0, transition: "opacity 300ms" }}>
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            style={{ transformOrigin: "3px 3px", transition: "transform 120ms ease", filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.45))" }}
          >
            <path d="M3 2.5 17 9l-6.1 1.9L8.8 17z" fill={a.color} stroke="#ffffff" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
          <span
            className="absolute left-4 top-4 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold shadow-md"
            style={{ background: a.color, color: "#ffffff", boxShadow: "0 0 0 1.5px rgba(255,255,255,0.85), 0 4px 10px rgba(0,0,0,0.25)" }}
          >
            {a.name}
          </span>
        </div>
      ))}
    </div>
  )
}

const fetcher = async (url: string): Promise<GrokStatus | null> => {
  const res = await fetch(url, { cache: "no-store" })
  return res.ok ? res.json() : null
}

/**
 * Enquanto o Grok Bot do cliente está ligado, mostra na tela de negociação vários cursores
 * trabalhando sozinhos. É uma visualização: as ordens reais continuam vindo do robô no servidor.
 */
export function GrokAutopilot({ enabled, rootRef }: { enabled: boolean; rootRef: RefObject<HTMLDivElement | null> }) {
  const { data } = useSWR<GrokStatus | null>(enabled ? "/api/iagrok/status" : null, fetcher, { refreshInterval: 5000 })
  const [cursorsHidden, setCursorsHidden] = useState(false)
  if (!data?.running) return null

  const Toggle = cursorsHidden ? Eye : EyeOff
  return (
    <>
      {!cursorsHidden && <CursorLayer rootRef={rootRef} lastMessage={data.lastMessage} />}
      <div
        role="status"
        // Em pé no celular a tela pede para girar o aparelho (camada z-50); o aviso fica por cima dela.
        className="fixed bottom-3 left-3 z-40 flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-full border border-term-line bg-term-panel py-1 pl-1.5 pr-1 text-term-text shadow-lg phone-portrait:bottom-6 phone-portrait:left-1/2 phone-portrait:z-[60] phone-portrait:-translate-x-1/2"
      >
        <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-term-bg">
          <Image src="/images/grok-mascot.png" alt="" fill sizes="32px" className="scale-[1.42] object-cover" />
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="flex items-center gap-1.5 text-xs font-semibold">
            <span className="size-1.5 animate-pulse rounded-full bg-long" aria-hidden="true" />
            Grok Bot operando
          </span>
          <span className="truncate text-xs text-term-muted phone:hidden phone-portrait:hidden">
            {`Conta ${data.account === "real" ? "real" : "demo"}${data.focus ? ` · ${data.focus.replace(/USDT$/, "/USDT")}` : ""}`}
          </span>
          <span className="hidden whitespace-nowrap text-xs text-term-muted phone-portrait:inline">Gire o celular para ver os agentes</span>
        </span>
        <Link
          href="/iagrok"
          className="flex h-11 items-center rounded-full px-3 text-xs font-semibold text-primary hover:bg-term-line/60"
        >
          Abrir
        </Link>
        <button
          type="button"
          onClick={() => setCursorsHidden((v) => !v)}
          aria-label={cursorsHidden ? "Mostrar cursores do robô" : "Ocultar cursores do robô"}
          title={cursorsHidden ? "Mostrar cursores" : "Ocultar cursores"}
          className="flex size-11 items-center justify-center rounded-full text-term-muted hover:bg-term-line/60 hover:text-term-text phone-portrait:hidden"
        >
          <Toggle className="size-4" aria-hidden="true" />
        </button>
      </div>
    </>
  )
}
