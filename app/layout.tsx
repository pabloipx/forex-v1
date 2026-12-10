import type React from "react"
import type { Metadata, Viewport } from "next"
import { cookies } from "next/headers"
import { Inter, JetBrains_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { LocaleProvider } from "@/components/i18n/locale-provider"
import { LOCALE_COOKIE, LOCALE_HTML, parseLocale } from "@/lib/i18n/locale"
import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" })
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" })

export const metadata: Metadata = {
  title: "Kryptobit — Forex e Futuros",
  description: "Negocie Forex, metais e futuros perpétuos com alavancagem na Kryptobit",
  generator: "Kryptobit",
  icons: { icon: "/images/kryptobit-icon.png", apple: "/images/kryptobit-icon.png" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0B0F14",
  viewportFit: "cover",
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const locale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value)
  return (
    <html
      lang={LOCALE_HTML[locale]}
      className={`${inter.variable} ${jetbrainsMono.variable} bg-[#0B0F14]`}
      style={{ height: "100%" }}
      data-scroll-behavior="smooth"
    >
      <body
        className={`${inter.className} antialiased bg-[#0B0F14]`}
        style={{
          minHeight: "100%",
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: "env(safe-area-inset-bottom)",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
        }}
      >
        <LocaleProvider initialLocale={locale}>{children}</LocaleProvider>
        <Analytics />
      </body>
    </html>
  )
}
