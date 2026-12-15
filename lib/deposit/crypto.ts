export type CryptoType = "usdt" | "btc" | "eth" | "sol"

export interface CryptoOption {
  id: CryptoType
  symbol: string
  name: string
  glyph: string
  network: string
  wallet: string
  color: string
}

export const CRYPTO_OPTIONS: Record<CryptoType, CryptoOption> = {
  usdt: {
    id: "usdt",
    symbol: "USDT",
    name: "Tether",
    glyph: "₮",
    network: "ERC-20",
    wallet: "0x573A77CcEC4978c9f89Bd051372461a1D75Ac5D3",
    color: "#26A17B",
  },
  btc: {
    id: "btc",
    symbol: "BTC",
    name: "Bitcoin",
    glyph: "₿",
    network: "BTC",
    wallet: "bc1qdw624dgfmnyxg22xwsj4pu6vq0rwacv4eqfv25",
    color: "#F7931A",
  },
  eth: {
    id: "eth",
    symbol: "ETH",
    name: "Ethereum",
    glyph: "Ξ",
    network: "ETH",
    wallet: "0x573A77CcEC4978c9f89Bd051372461a1D75Ac5D3",
    color: "#627EEA",
  },
  sol: {
    id: "sol",
    symbol: "SOL",
    name: "Solana",
    glyph: "S",
    network: "SOL",
    wallet: "CHT8vC4F9TopNPfXt5h2XN9Hib75UqB8NgDxDcxqeJCh",
    color: "#9945FF",
  },
}

export const CRYPTO_LIST = Object.values(CRYPTO_OPTIONS)

export const CRYPTO_MIN_USD = 20
export const USD_TO_BRL = 6.0

export function isCryptoType(value: unknown): value is CryptoType {
  return typeof value === "string" && value in CRYPTO_OPTIONS
}
