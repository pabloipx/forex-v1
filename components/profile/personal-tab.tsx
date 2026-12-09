"use client"

import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import { Circle } from "lucide-react"
import type { ProfileData } from "./use-profile"
import { REQUIRED_FIELDS, profileCompletion } from "@/lib/profile-completeness"

const REQUIRED = new Set<string>(REQUIRED_FIELDS.map((f) => f.key))

type FieldKey =
  | "full_name"
  | "nickname"
  | "phone"
  | "document_number"
  | "birth_date"
  | "country"
  | "address_line"
  | "city"
  | "state"
  | "postal_code"
  | "occupation"

const FIELDS: { key: FieldKey; label: string; type?: string; max?: number; span?: boolean; auto?: string }[] = [
  { key: "full_name", label: "Nome completo", max: 120, span: true, auto: "name" },
  { key: "nickname", label: "Apelido (exibido no app)", max: 40, auto: "nickname" },
  { key: "phone", label: "Telefone", type: "tel", max: 30, auto: "tel" },
  { key: "document_number", label: "CPF / Documento", max: 30 },
  { key: "birth_date", label: "Data de nascimento", type: "date", auto: "bday" },
  { key: "occupation", label: "Profissão", max: 80, auto: "organization-title" },
  { key: "address_line", label: "Endereço", max: 200, span: true, auto: "street-address" },
  { key: "city", label: "Cidade", max: 80, auto: "address-level2" },
  { key: "state", label: "Estado", max: 40, auto: "address-level1" },
  { key: "postal_code", label: "CEP", max: 15, auto: "postal-code" },
]

const COUNTRIES = [
  ["BR", "Brasil"],
  ["PT", "Portugal"],
  ["US", "Estados Unidos"],
  ["AR", "Argentina"],
  ["MX", "México"],
  ["CO", "Colômbia"],
  ["CL", "Chile"],
  ["ES", "Espanha"],
] as const

const EXPERIENCE = [
  ["beginner", "Iniciante (menos de 1 ano)"],
  ["intermediate", "Intermediário (1 a 3 anos)"],
  ["advanced", "Avançado (mais de 3 anos)"],
  ["professional", "Profissional"],
] as const

const inputCls =
  "h-12 w-full rounded-lg border border-transparent bg-[#f3f5f7] px-4 text-base text-[#121214] outline-none focus:border-[#2190ff] md:text-sm"

function ProgressRing({ percent, done }: { percent: number; done: boolean }) {
  const radius = 18
  const circumference = 2 * Math.PI * radius
  return (
    <div className="relative size-12 shrink-0" role="img" aria-label={`Cadastro ${percent}% preenchido`}>
      <svg viewBox="0 0 44 44" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="22" cy="22" r={radius} fill="none" stroke="#e6e8eb" strokeWidth="4" />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          stroke={done ? "#16a34a" : "#2190ff"}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums">{`${percent}%`}</span>
    </div>
  )
}

export function PersonalTab({ profile, onSave }: { profile: ProfileData; onSave: (p: Record<string, string | null>) => Promise<unknown> }) {
  const initial = () =>
    Object.fromEntries(
      [...FIELDS.map((f) => f.key), "country", "trading_experience"].map((k) => [k, (profile[k as keyof ProfileData] as string) ?? ""]),
    ) as Record<string, string>
  const [form, setForm] = useState(initial)
  const [saving, setSaving] = useState(false)
  const dirty = JSON.stringify(form) !== JSON.stringify(initial())
  const completion = profileCompletion(form)
  const issueKeys = new Set<string>(completion.issues.map((i) => i.key))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await onSave(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null])))
      toast.success("Dados atualizados")
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6 rounded-xl border border-[#e6e8eb] bg-white p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">Dados pessoais</h2>
        <p className="text-sm text-[#81858c]">Usados para verificação de identidade e saques.</p>
      </div>

      <div className={`flex flex-col gap-4 rounded-xl p-4 ${completion.complete ? "bg-[#16a34a]/5" : "bg-[#f7f8fa]"}`}>
        <div className="flex items-center gap-3">
          <ProgressRing percent={completion.percent} done={completion.complete} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-sm font-semibold text-pretty">
              {completion.complete ? "Cadastro completo — saques liberados" : "Complete o cadastro para liberar saques"}
            </p>
            <p className="text-xs text-[#81858c]">
              {completion.complete
                ? "Todos os dados obrigatórios foram preenchidos."
                : `${completion.issues.length} ${completion.issues.length === 1 ? "item pendente" : "itens pendentes"}`}
            </p>
          </div>
        </div>
        {!completion.complete && (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-[#e6e8eb] pt-4">
            {completion.issues.map((i) => (
              <li key={i.key} className="flex items-start gap-2 text-xs leading-snug">
                <Circle className="mt-px size-3.5 shrink-0 text-[#c5c8ce]" aria-hidden="true" />
                <span className="min-w-0">
                  {i.label}
                  {i.problem.toLowerCase() !== "não preenchido" && <span className="block text-[#dc2626]">{i.problem}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className="text-xs text-[#81858c]">E-mail</span>
          <input value={profile.email} disabled className={`${inputCls} opacity-60`} />
        </label>
        {FIELDS.map((f) => (
          <label key={f.key} className={`flex flex-col gap-1.5 ${f.span ? "sm:col-span-2" : ""}`}>
            <span className="text-xs text-[#81858c]">
              {f.label}
              {REQUIRED.has(f.key) && <span className="text-[#dc2626]">{" *"}</span>}
            </span>
            <input
              type={f.type ?? "text"}
              required={REQUIRED.has(f.key)}
              aria-invalid={issueKeys.has(f.key) || undefined}
              value={form[f.key]}
              maxLength={f.max}
              autoComplete={f.auto}
              onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
              className={inputCls}
            />
          </label>
        ))}
        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-[#81858c]">País</span>
          <select value={form.country} onChange={(e) => setForm((s) => ({ ...s, country: e.target.value }))} className={inputCls}>
            <option value="">Selecione</option>
            {COUNTRIES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-[#81858c]">Experiência com trading</span>
          <select
            value={form.trading_experience || "beginner"}
            onChange={(e) => setForm((s) => ({ ...s, trading_experience: e.target.value }))}
            className={inputCls}
          >
            {EXPERIENCE.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-[#e6e8eb] pt-4">
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={() => setForm(initial())}
          className="h-11 rounded-lg px-4 text-sm text-[#81858c] hover:text-[#121214] disabled:opacity-40"
        >
          Descartar
        </button>
        <button
          type="submit"
          disabled={!dirty || saving}
          className="h-11 rounded-lg bg-[#121214] px-5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40"
        >
          {saving ? "Salvando..." : "Salvar alterações"}
        </button>
      </div>
    </form>
  )
}
