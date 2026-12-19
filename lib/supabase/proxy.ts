import { NextResponse, type NextRequest } from "next/server"

const PROTECTED_ROUTES = ["/trade", "/profile", "/transactions", "/withdraw", "/deposit", "/settings", "/help"]

function hasSessionCookie(request: NextRequest) {
  return request.cookies.getAll().some((cookie) => cookie.name.includes("auth-token"))
}

function loginRedirect(request: NextRequest) {
  const url = request.nextUrl.clone()
  url.pathname = "/auth/login"
  return NextResponse.redirect(url)
}

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname === "/trade" || pathname.startsWith("/trade/")) {
    const url = request.nextUrl.clone()
    url.pathname = "/futures"
    return NextResponse.redirect(url, 308)
  }

  // Não consultar o Supabase aqui. Quando o banco demora, a Vercel mata o
  // middleware e a página inteira vira 504, inclusive a home e o login.
  const isProtectedRoute = PROTECTED_ROUTES.some((route) => pathname.startsWith(route))
  if (isProtectedRoute && !hasSessionCookie(request)) return loginRedirect(request)

  return NextResponse.next({ request })
}
