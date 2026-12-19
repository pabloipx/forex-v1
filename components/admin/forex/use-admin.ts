"use client"

import useSWR, { mutate } from "swr"

export type AdminView =
  | "overview"
  | "positions"
  | "orders"
  | "users"
  | "markets"
  | "kyc"
  | "adjustments"
  | "withdrawals"
  | "deposits"
  | "launches"
  | "investors_crypto"
  | "investors_passive"
  | "invest_rates"

export const brl = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

class AdminFetchError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

const fetcher = async (url: string) => {
  let res: Response
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) })
  } catch (e) {
    if (e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError")) {
      throw new AdminFetchError("O banco não respondeu a tempo.", 504)
    }
    throw e
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new AdminFetchError(json.error ?? "Erro ao carregar", res.status)
  return json.data
}

export function useAdminView<T>(view: AdminView, refreshMs = 0) {
  return useSWR<T>(`/api/admin/forex?view=${view}`, fetcher, {
    refreshInterval: refreshMs,
    revalidateOnFocus: false,
    errorRetryInterval: 20000,
    errorRetryCount: 1,
    keepPreviousData: true,
  })
}

export async function adminAction<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/admin/forex", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error ?? "Falha na operação")
  return json as T
}

export function refreshAdmin(...views: AdminView[]) {
  return Promise.all(views.map((v) => mutate(`/api/admin/forex?view=${v}`)))
}

export const usd = (v: number | null | undefined, d = 2) =>
  v == null || !Number.isFinite(v)
    ? "—"
    : v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })

export const signedUsd = (v: number) => `${v >= 0 ? "+" : ""}${usd(v)}`

export const dateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—"
