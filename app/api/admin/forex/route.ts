import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { isAdminRequest, unauthorizedResponse } from "@/lib/admin/session"
import { errorResponse } from "@/lib/futures/http"
import { MARKET_MAP } from "@/lib/futures/markets"
import {
  adjustBalance,
  forceCancelOrder,
  forceClosePosition,
  forceSetPositionStops,
  getOverview,
  listAdjustments,
  listKyc,
  listMarketSettings,
  listOpenOrders,
  listOpenPositions,
  listUsers,
  listWithdrawals,
  listDeposits,
  reviewWithdrawal,
  reviewDeposit,
  reviewKyc,
  setBalance,
  setUserBlocked,
  signKycFile,
  updateUserProfile,
  setWithdrawLimit,
  setRobotLimit,
  updateMarket,
} from "@/lib/admin/forex-admin"
import {
  deleteLaunch,
  getHolderSummary,
  launchInputSchema,
  listLaunches,
  saveLaunch,
  setLaunchListed,
  setLaunchPrice,
  setLaunchTradePrice,
} from "@/lib/launches"
import { listCryptoInvestors, listPassiveInvestors } from "@/lib/admin/investors"
import { investRatesInputSchema, investTermsInputSchema, listInvestRates, saveInvestConfig } from "@/lib/invest-rates"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const views = {
  overview: getOverview,
  positions: listOpenPositions,
  orders: listOpenOrders,
  users: listUsers,
  markets: listMarketSettings,
  kyc: listKyc,
  adjustments: listAdjustments,
  withdrawals: listWithdrawals,
  deposits: listDeposits,
  launches: async () => {
    const [launches, holders] = await Promise.all([listLaunches({ onlyVisible: false }), getHolderSummary()])
    return launches.map((l) => ({ ...l, holders: holders.find((h) => h.launch_id === l.id) ?? null }))
  },
  investors_crypto: listCryptoInvestors,
  investors_passive: listPassiveInvestors,
  invest_rates: listInvestRates,
} as const

export async function GET(request: NextRequest) {
  if (!(await isAdminRequest())) return unauthorizedResponse()
  const view = request.nextUrl.searchParams.get("view") as keyof typeof views | null
  if (!view || !(view in views)) return NextResponse.json({ error: "Visão inválida" }, { status: 400 })
  try {
    return NextResponse.json({ data: await views[view]() })
  } catch (e) {
    return errorResponse(e)
  }
}

const uuid = z.string().min(1).max(64)

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("close_position"), userId: uuid, positionId: uuid }),
  z.object({
    action: z.literal("set_position_stops"),
    userId: uuid,
    positionId: uuid,
    stopGainPercent: z.number().finite().min(0.1).max(100).nullable(),
    stopLossPercent: z.number().finite().min(0.1).max(100).nullable(),
  }),
  z.object({ action: z.literal("cancel_order"), userId: uuid, orderId: uuid }),
  z.object({
    action: z.literal("block_user"),
    userId: uuid,
    blocked: z.boolean(),
    reason: z.string().trim().max(500).nullish(),
  }),
  z.object({
    action: z.literal("adjust_balance"),
    userId: uuid,
    isDemo: z.boolean(),
    amount: z.number().finite(),
    note: z.string().max(200).nullish(),
  }),
  z.object({
    action: z.literal("set_balance"),
    userId: uuid,
    isDemo: z.boolean(),
    balance: z.number().finite().min(0).max(10_000_000),
    note: z.string().max(200).nullish(),
  }),
  z.object({
    action: z.literal("set_withdraw_limit"),
    userId: uuid,
    limit: z.number().finite().positive().max(10_000_000).nullable(),
  }),
  z.object({
    action: z.literal("set_robot_limit"),
    userId: uuid,
    limit: z.number().finite().positive().max(10_000_000).nullable(),
  }),
  z.object({
    action: z.literal("update_profile"),
    userId: uuid,
    profile: z
      .object({
        email: z.string().trim().email("E-mail inválido").max(254).optional(),
        full_name: z.string().trim().max(120).nullish(),
        nickname: z.string().trim().max(60).nullish(),
        phone: z
          .string()
          .trim()
          .max(30)
          .refine((v) => !v || /^\+?[\d\s()-]{10,}$/.test(v), "Telefone incompleto")
          .nullish(),
        document_number: z.string().trim().max(30).nullish(),
        birth_date: z
          .string()
          .trim()
          .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data no formato AAAA-MM-DD")
          .nullish(),
        occupation: z.string().trim().max(80).nullish(),
        address_line: z.string().trim().max(200).nullish(),
        city: z.string().trim().max(80).nullish(),
        state: z.string().trim().max(40).nullish(),
        postal_code: z.string().trim().max(20).nullish(),
        country: z.string().trim().max(40).nullish(),
      })
      .strict(),
  }),
  z.object({ action: z.literal("review_kyc"), id: uuid, approve: z.boolean(), reason: z.string().max(300).nullish() }),
  z.object({ action: z.literal("kyc_file"), path: z.string().min(1).max(500) }),
  z.object({
    action: z.literal("review_withdrawal"),
    id: z.string().uuid(),
    status: z.enum(["approved", "paid", "rejected"]),
    reason: z.string().max(300).nullish(),
  }),
  z.object({ action: z.literal("review_deposit"), id: z.string().uuid(), confirm: z.boolean() }),
  z.object({
    action: z.literal("update_market"),
    symbol: z.string().refine((s) => s in MARKET_MAP, "Mercado inválido"),
    enabled: z.boolean().optional(),
    maxLeverage: z.number().int().min(1).max(1000).optional(),
    takerFee: z.number().min(0).max(0.01).optional(),
    makerFee: z.number().min(-0.001).max(0.01).optional(),
    spreadBps: z.number().min(0).max(500).optional(),
  }),
  z.object({ action: z.literal("save_launch"), launch: launchInputSchema }),
  z.object({ action: z.literal("delete_launch"), id: z.string().uuid() }),
  z.object({ action: z.literal("set_launch_price"), id: z.string().uuid(), price: z.number().finite().positive().max(1e9) }),
  z.object({ action: z.literal("set_launch_trade_price"), id: z.string().uuid(), price: z.number().finite().positive().max(1e9) }),
  z.object({ action: z.literal("set_launch_listed"), id: z.string().uuid(), listed: z.boolean() }),
  z.object({
    action: z.literal("set_invest_rates"),
    rates: investRatesInputSchema.optional(),
    terms: investTermsInputSchema.optional(),
  }),
])

export async function POST(request: NextRequest) {
  if (!(await isAdminRequest())) return unauthorizedResponse()
  const parsed = actionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 })
  }
  const a = parsed.data
  try {
    switch (a.action) {
      case "close_position":
        return NextResponse.json({ success: true, result: await forceClosePosition(a.userId, a.positionId) })
      case "set_position_stops":
        return NextResponse.json({
          success: true,
          result: await forceSetPositionStops(a.userId, a.positionId, a.stopGainPercent, a.stopLossPercent),
        })
      case "cancel_order":
        return NextResponse.json({ success: true, result: await forceCancelOrder(a.userId, a.orderId) })
      case "block_user":
        await setUserBlocked(a.userId, a.blocked, a.reason ?? null)
        return NextResponse.json({ success: true })
      case "adjust_balance":
        return NextResponse.json({ success: true, balance: await adjustBalance(a.userId, a.isDemo, a.amount, a.note ?? null) })
      case "set_balance":
        return NextResponse.json({ success: true, balance: await setBalance(a.userId, a.isDemo, a.balance, a.note ?? null) })
      case "update_profile":
        await updateUserProfile(a.userId, a.profile)
        return NextResponse.json({ success: true })
      case "set_withdraw_limit":
        return NextResponse.json({ success: true, limit: await setWithdrawLimit(a.userId, a.limit) })
      case "set_robot_limit":
        return NextResponse.json({ success: true, limit: await setRobotLimit(a.userId, a.limit) })
      case "review_kyc":
        await reviewKyc(a.id, a.approve, a.reason ?? null)
        return NextResponse.json({ success: true })
      case "review_withdrawal":
        return NextResponse.json({ success: true, status: await reviewWithdrawal(a.id, a.status, a.reason ?? null) })
      case "review_deposit":
        return NextResponse.json({ success: true, status: await reviewDeposit(a.id, a.confirm) })
      case "kyc_file":
        return NextResponse.json({ success: true, url: await signKycFile(a.path) })
      case "update_market": {
        const { action: _action, symbol, ...patch } = a
        return NextResponse.json({ success: true, market: await updateMarket(symbol, patch) })
      }
      case "save_launch":
        return NextResponse.json({ success: true, launch: await saveLaunch(a.launch) })
      case "delete_launch":
        return NextResponse.json({ success: true, refunded: await deleteLaunch(a.id) })
      case "set_launch_price":
        return NextResponse.json({ success: true, launch: await setLaunchPrice(a.id, a.price) })
      case "set_launch_trade_price":
        return NextResponse.json({ success: true, launch: await setLaunchTradePrice(a.id, a.price) })
      case "set_launch_listed":
        return NextResponse.json({ success: true, launch: await setLaunchListed(a.id, a.listed) })
      case "set_invest_rates":
        if (!a.rates && !a.terms) return NextResponse.json({ error: "Nenhuma alteração informada" }, { status: 400 })
        return NextResponse.json({ success: true, rates: await saveInvestConfig(a.rates, a.terms) })
    }
  } catch (e) {
    return errorResponse(e)
  }
}
