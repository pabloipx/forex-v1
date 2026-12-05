import type { Metadata, Viewport } from "next"
import { GrokDesk } from "@/components/iagrok/grok-desk"

export const metadata: Metadata = {
  title: "Grok Bot Trading Desk | Kryptobit",
  description: "Robô de IA que varre o mercado, encontra sinais e opera com TP e SL na sua conta Kryptobit.",
}

export const viewport: Viewport = {
  themeColor: "#eceef2",
}

export default function IaGrokPage() {
  return <GrokDesk />
}
