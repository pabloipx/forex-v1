/** A IA Grok está pausada: o START não liga o robô. */
export const GROK_PAUSED = false

/** Mínimo informado no pop-up para voltar a usar. */
export const GROK_MIN_BALANCE_USD = 6000

export function grokPausedMessage(minUsd = GROK_MIN_BALANCE_USD) {
  const amount = minUsd.toLocaleString("pt-BR", { maximumFractionDigits: 0 })
  return `A IA Grok está pausada. Para usar, é preciso ter no mínimo US$ ${amount} depositados na conta real.`
}
