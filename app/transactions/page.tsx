import type { Metadata } from "next"
import { PositionsHistory } from "@/components/transactions/positions-history"

export const metadata: Metadata = {
  title: "Transações | Kryptobit",
  description: "Histórico das suas posições abertas e encerradas na Kryptobit.",
}

export default function TransactionsPage() {
  return <PositionsHistory />
}
