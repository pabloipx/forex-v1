// Gera lib/futures/okx-markets.json com todos os perpétuos USDT ativos na OKX.
// Rodar de novo para incluir novas listagens: node scripts/sync-okx-markets.mjs
import { writeFileSync } from "node:fs"

const decimalsOf = (s) => {
  const [, frac = ""] = String(s).split(".")
  return frac.replace(/0+$/, "").length
}
const mul = (a, b) => {
  const d = decimalsOf(a) + decimalsOf(b)
  return Number((Number(a) * Number(b)).toFixed(d))
}

const res = await fetch("https://www.okx.com/api/v5/public/instruments?instType=SWAP")
if (!res.ok) throw new Error(`OKX ${res.status}`)
const { data } = await res.json()

const rows = data
  .filter((i) => i.settleCcy === "USDT" && i.ctType === "linear" && i.state === "live")
  .map((i) => {
    const base = String(i.uly).split("-")[0]
    const qtyStep = mul(i.lotSz, i.ctVal)
    const minQty = Math.max(qtyStep, mul(i.minSz, i.ctVal))
    const maxQty = mul(i.maxLmtSz, i.ctVal)
    // [base, ctVal, qtyStep, minQty, maxQty, priceDecimals, maxLeverage, listTime]
    return [base, Number(i.ctVal), qtyStep, minQty, maxQty, decimalsOf(i.tickSz), Math.min(100, Number(i.lever) || 20), Number(i.listTime) || 0]
  })
  .filter((r) => /^[A-Z0-9]+$/.test(r[0]) && r[2] > 0)
  .sort((a, b) => a[0].localeCompare(b[0]))

writeFileSync(new URL("../lib/futures/okx-markets.json", import.meta.url), JSON.stringify(rows))
console.log(`${rows.length} mercados gravados`)
