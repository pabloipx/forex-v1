export const TRADER_NOTICE_KEY = "trader_notice"

export type TraderNotice = {
  enabled: boolean
  title: string
  body: string
  updatedAt: string
}

export const DEFAULT_TRADER_NOTICE: TraderNotice = {
  enabled: true,
  title: "Nota oficial — Kryptobit",
  updatedAt: "2026-12-19T12:00:00.000Z",
  body: `Atualização de segurança e normalização dos serviços

19 de dezembro de 2026

Na manhã deste sábado, a Kryptobit realizou uma atualização preventiva em sua infraestrutura tecnológica, com foco no fortalecimento dos mecanismos de segurança digital e na preparação para os desafios da era pós-quântica.

A iniciativa tem como objetivo ampliar a proteção contra ameaças cibernéticas emergentes, incluindo aquelas potencializadas pelo avanço da inteligência artificial e da computação quântica.

A evolução da segurança criptográfica é uma preocupação crescente no mercado financeiro global, sendo também objeto de pesquisas e iniciativas de desenvolvimento nos ecossistemas Bitcoin e Ethereum, além de diversas instituições financeiras e tecnológicas internacionais.

Informamos que o procedimento de atualização foi concluído e que os serviços da plataforma foram normalizados.

Reforçamos que nossas iniciativas de segurança têm como principal objetivo proteger os ativos, os dados e as operações dos nossos clientes, acompanhando a evolução tecnológica do mercado financeiro mundial.

Agradecemos pela compreensão e pela confiança depositada em nossa instituição.

Kryptobit
Tecnologia, segurança e inovação.

Departamento de Tecnologia e Segurança da Informação`,
}

export function parseTraderNotice(value: unknown): TraderNotice | null {
  let raw = value
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!raw || typeof raw !== "object") return null
  const row = raw as Partial<TraderNotice>
  const title = String(row.title ?? "").trim()
  const body = String(row.body ?? "").trim()
  if (!title || !body) return null
  return {
    enabled: row.enabled !== false,
    title: title.slice(0, 120),
    body: body.slice(0, 4000),
    updatedAt: String(row.updatedAt || DEFAULT_TRADER_NOTICE.updatedAt),
  }
}
