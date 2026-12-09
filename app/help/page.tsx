"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ExchangeTopbar } from "@/components/deposit/exchange-topbar"
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  FileText,
  HelpCircle,
  DollarSign,
  Shield,
  CreditCard,
  TrendingUp,
} from "lucide-react"

interface FAQItem {
  question: string
  answer: string
  category: string
}

const faqs: FAQItem[] = [
  {
    category: "trading",
    question: "Como faço para começar a operar?",
    answer:
      "Para começar a operar, primeiro faça um depósito na sua conta. Depois, vá para a tela de trading, selecione o ativo que deseja operar, defina o valor do investimento e o tempo de expiração, e clique em 'Acima' (Call) se acredita que o preço vai subir, ou 'Abaixo' (Put) se acredita que vai descer.",
  },
  {
    category: "trading",
    question: "O que é conta Demo?",
    answer:
      "A conta Demo é uma conta de prática com saldo virtual de R$ 10.000,00. Você pode usar para aprender a operar sem arriscar dinheiro real. Os resultados não afetam seu saldo real.",
  },
  {
    category: "trading",
    question: "Qual o valor mínimo para operar?",
    answer:
      "O valor mínimo para cada operação é de R$ 1,00. Você pode ajustar o valor conforme sua estratégia de trading.",
  },
  {
    category: "deposito",
    question: "Como faço um depósito?",
    answer:
      "Vá em Perfil > Depósito, selecione o valor desejado e gere o QR Code PIX. Escaneie o código com o app do seu banco ou copie o código para fazer o pagamento. O saldo é creditado automaticamente após a confirmação.",
  },
  {
    category: "deposito",
    question: "Qual o valor mínimo de depósito?",
    answer: "O valor mínimo para depósito é de R$ 50,00.",
  },
  {
    category: "deposito",
    question: "Quanto tempo leva para o depósito cair?",
    answer:
      "Depósitos via PIX são processados em até 15 minutos. Assim que o pagamento for confirmado pelo banco, seu saldo será atualizado automaticamente.",
  },
  {
    category: "saque",
    question: "Como solicitar um saque?",
    answer:
      "Vá em Perfil > Saque, informe o valor e sua chave PIX. O saque é processado em até 72 horas úteis após a solicitação.",
  },
  {
    category: "saque",
    question: "Qual o valor mínimo para saque?",
    answer: "O valor mínimo para saque é de R$ 100,00.",
  },
  {
    category: "seguranca",
    question: "Meus dados estão seguros?",
    answer:
      "Sim! Utilizamos criptografia de ponta a ponta e seguimos as melhores práticas de segurança. Seus dados financeiros nunca são compartilhados com terceiros.",
  },
  {
    category: "seguranca",
    question: "Como proteger minha conta?",
    answer:
      "Recomendamos usar uma senha forte e única, não compartilhar seus dados de acesso e verificar sua conta através do KYC.",
  },
]

const categories = [
  { id: "all", name: "Todas", icon: HelpCircle },
  { id: "trading", name: "Trading", icon: TrendingUp },
  { id: "deposito", name: "Depósito", icon: DollarSign },
  { id: "saque", name: "Saque", icon: CreditCard },
  { id: "seguranca", name: "Segurança", icon: Shield },
]

export default function HelpPage() {
  const router = useRouter()
  const [selectedCategory, setSelectedCategory] = useState("all")
  const [expandedFAQ, setExpandedFAQ] = useState<number | null>(null)

  const filteredFAQs = selectedCategory === "all" ? faqs : faqs.filter((faq) => faq.category === selectedCategory)

  return (
    <div className="min-h-screen bg-white font-sans text-[#121214]">
      <ExchangeTopbar />
      <div className="flex items-center gap-3 border-b border-[#e6e8eb] px-4 py-4">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Voltar"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e8eb] hover:bg-[#f7f8fa]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="text-xl font-bold">Central de Ajuda</h1>
      </div>

      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
        <div className="rounded-xl border border-[#e6e8eb] bg-[#f7f8fa] p-4">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#2190ff]/10">
              <MessageCircle className="h-5 w-5 text-[#2190ff]" />
            </div>
            <div>
              <h2 className="font-semibold">Precisa de ajuda?</h2>
              <p className="text-sm text-[#81858c]">Fale com nosso suporte</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push("/suporte")}
            className="h-11 w-full rounded-lg bg-[#121214] text-sm font-semibold text-white"
          >
            Iniciar atendimento
          </button>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-[#81858c]">Categorias</h2>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex h-9 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-medium ${
                  selectedCategory === cat.id
                    ? "border-[#121214] bg-[#121214] text-white"
                    : "border-[#e6e8eb] text-[#81858c]"
                }`}
              >
                <cat.icon className="h-4 w-4" />
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-[#81858c]">Perguntas frequentes</h2>
          <div className="flex flex-col gap-2">
            {filteredFAQs.map((faq, index) => (
              <div key={faq.question} className="overflow-hidden rounded-xl border border-[#e6e8eb]">
                <button
                  type="button"
                  onClick={() => setExpandedFAQ(expandedFAQ === index ? null : index)}
                  aria-expanded={expandedFAQ === index}
                  className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <span className="text-sm font-medium">{faq.question}</span>
                  {expandedFAQ === index ? (
                    <ChevronUp className="h-5 w-5 shrink-0 text-[#81858c]" />
                  ) : (
                    <ChevronDown className="h-5 w-5 shrink-0 text-[#81858c]" />
                  )}
                </button>
                {expandedFAQ === index && (
                  <p className="px-4 pb-4 text-sm leading-relaxed text-[#81858c]">{faq.answer}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-[#81858c]">Recursos</h2>
          <div className="flex flex-col gap-2">
            {[
              { icon: FileText, label: "Termos de Uso" },
              { icon: Shield, label: "Política de Privacidade" },
            ].map((item) => (
              <div key={item.label} className="flex min-h-12 items-center gap-3 rounded-xl border border-[#e6e8eb] px-4">
                <item.icon className="h-5 w-5 text-[#81858c]" aria-hidden="true" />
                <span className="text-sm font-medium">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
