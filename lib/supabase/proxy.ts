import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

const PROTECTED_ROUTES = ["/trade", "/profile", "/transactions", "/withdraw", "/deposit", "/settings", "/help"]
const AUTH_TIMEOUT_MS = 2500

function hasSessionCookie(request: NextRequest) {
  return request.cookies.getAll().some((cookie) => cookie.name.includes("auth-token"))
}

function loginRedirect(request: NextRequest) {
  const url = request.nextUrl.clone()
  url.pathname = "/auth/login"
  return NextResponse.redirect(url)
}

export async function updateSession(request: NextRequest) {
  // Se Supabase não está configurado, apenas passa adiante
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next({ request })
  }

  let supabaseResponse = NextResponse.next({ request })
  const isProtectedRoute = PROTECTED_ROUTES.some((route) => request.nextUrl.pathname.startsWith(route))

  if (request.nextUrl.pathname === "/trade" || request.nextUrl.pathname.startsWith("/trade/")) {
    const url = request.nextUrl.clone()
    url.pathname = "/futures"
    return NextResponse.redirect(url, 308)
  }

  // Sem cookie não há sessão para renovar. Chamar o Auth aqui só segura a página
  // quando o serviço está lento e a Vercel responde 504.
  if (!hasSessionCookie(request)) {
    return isProtectedRoute ? loginRedirect(request) : supabaseResponse
  }

  const authAbort = new AbortController()
  const authTimer = setTimeout(() => authAbort.abort(), AUTH_TIMEOUT_MS)

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      global: {
        fetch: (input, init) => fetch(input, { ...init, signal: authAbort.signal }),
      },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options))
        },
      },
    })

    // getClaims valida o JWT localmente (JWKS em cache) e so vai a rede quando precisa renovar a sessao.
    const { data } = await supabase.auth.getClaims()
    const user = data?.claims?.sub ? data.claims : null

    if (isProtectedRoute && !user) {
      return loginRedirect(request)
    }

    if (user && request.nextUrl.pathname.startsWith("/auth/")) {
      const url = request.nextUrl.clone()
      url.pathname = "/futures"
      return NextResponse.redirect(url)
    }
  } catch {
    // Auth lento ou fora do ar não pode derrubar o site com 504.
    if (isProtectedRoute) return loginRedirect(request)
  } finally {
    clearTimeout(authTimer)
  }

  return supabaseResponse
}
