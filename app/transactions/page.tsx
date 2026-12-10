import type { Metadata } from "next"
import { cookies } from "next/headers"
import { PositionsHistory } from "@/components/transactions/positions-history"
import { TERM_THEME_COOKIE, parseTermTheme } from "@/lib/futures/term-theme"

export const metadata: Metadata = {
  title: "Transações | Kryptobit",
  description: "Histórico das suas posições abertas e encerradas na Kryptobit.",
}

export default async function TransactionsPage() {
  const cookieStore = await cookies()
  const theme = parseTermTheme(cookieStore.get(TERM_THEME_COOKIE)?.value)
  return <PositionsHistory initialTheme={theme} />
}
