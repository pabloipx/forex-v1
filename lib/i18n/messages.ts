import type { Locale } from "./locale"

const pt = {
  nav: {
    markets: "Mercados",
    trade: "Trade",
    earn: "Ganhe",
    institutional: "Institucional",
    more: "Mais",
    deposit: "Depósito",
    withdraw: "Sacar",
    transactions: "Transações",
    verification: "Verificação",
    login: "Entrar",
    signup: "Criar conta",
    assets: "Ativos",
    futures: "Futuros",
    invest: "Renda passiva",
    history: "Histórico",
    negotiate: "Negociar",
    profile: "Meu perfil",
    settings: "Configurações",
    language: "Idioma",
    accountPrefs: "Preferências da conta",
    signOut: "Sair",
    signingOut: "Saindo...",
    orders: "Ordens e transações",
    account: "Conta",
    openMenu: "Abrir menu",
    closeMenu: "Fechar menu",
    home: "Kryptobit — página inicial",
  },
  settings: {
    title: "Configurações",
    back: "Voltar",
    edit: "Editar",
    editProfile: "Editar perfil",
    editProfileHint: "Nome, foto e telefone",
    changePassword: "Alterar senha",
    changePasswordHint: "Atualize sua senha de acesso",
    account: "Conta",
    preferences: "Preferências",
    security: "Segurança",
    notifications: "Notificações",
    notificationsHint: "Alertas de ordens e depósitos",
    darkMode: "Modo escuro",
    darkModeHint: "Aplica à tela de negociação",
    language: "Idioma",
    languageHint: "Português é o idioma principal",
    twoFactor: "Verificação em duas etapas",
    twoFactorHint: "Adicione uma camada extra de segurança",
    devices: "Dispositivos conectados",
    devicesHint: "Gerencie as sessões ativas",
    rights: "© 2026 Todos os direitos reservados",
  },
}

const en: typeof pt = {
  nav: {
    markets: "Markets",
    trade: "Trade",
    earn: "Earn",
    institutional: "Institutional",
    more: "More",
    deposit: "Deposit",
    withdraw: "Withdraw",
    transactions: "Transactions",
    verification: "Verification",
    login: "Log in",
    signup: "Create account",
    assets: "Assets",
    futures: "Futures",
    invest: "Earn",
    history: "History",
    negotiate: "Trade",
    profile: "My profile",
    settings: "Settings",
    language: "Language",
    accountPrefs: "Account preferences",
    signOut: "Log out",
    signingOut: "Logging out...",
    orders: "Orders and transactions",
    account: "Account",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    home: "Kryptobit — home",
  },
  settings: {
    title: "Settings",
    back: "Back",
    edit: "Edit",
    editProfile: "Edit profile",
    editProfileHint: "Name, photo and phone",
    changePassword: "Change password",
    changePasswordHint: "Update your login password",
    account: "Account",
    preferences: "Preferences",
    security: "Security",
    notifications: "Notifications",
    notificationsHint: "Order and deposit alerts",
    darkMode: "Dark mode",
    darkModeHint: "Applies to the trading screen",
    language: "Language",
    languageHint: "Portuguese is the default language",
    twoFactor: "Two-factor authentication",
    twoFactorHint: "Add an extra layer of security",
    devices: "Connected devices",
    devicesHint: "Manage active sessions",
    rights: "© 2026 All rights reserved",
  },
}

const es: typeof pt = {
  nav: {
    markets: "Mercados",
    trade: "Trade",
    earn: "Gana",
    institutional: "Institucional",
    more: "Más",
    deposit: "Depósito",
    withdraw: "Retirar",
    transactions: "Transacciones",
    verification: "Verificación",
    login: "Entrar",
    signup: "Crear cuenta",
    assets: "Activos",
    futures: "Futuros",
    invest: "Renta pasiva",
    history: "Historial",
    negotiate: "Operar",
    profile: "Mi perfil",
    settings: "Ajustes",
    language: "Idioma",
    accountPrefs: "Preferencias de la cuenta",
    signOut: "Salir",
    signingOut: "Saliendo...",
    orders: "Órdenes y transacciones",
    account: "Cuenta",
    openMenu: "Abrir menú",
    closeMenu: "Cerrar menú",
    home: "Kryptobit — inicio",
  },
  settings: {
    title: "Ajustes",
    back: "Volver",
    edit: "Editar",
    editProfile: "Editar perfil",
    editProfileHint: "Nombre, foto y teléfono",
    changePassword: "Cambiar contraseña",
    changePasswordHint: "Actualiza tu contraseña de acceso",
    account: "Cuenta",
    preferences: "Preferencias",
    security: "Seguridad",
    notifications: "Notificaciones",
    notificationsHint: "Alertas de órdenes y depósitos",
    darkMode: "Modo oscuro",
    darkModeHint: "Se aplica a la pantalla de trading",
    language: "Idioma",
    languageHint: "El portugués es el idioma principal",
    twoFactor: "Verificación en dos pasos",
    twoFactorHint: "Añade una capa extra de seguridad",
    devices: "Dispositivos conectados",
    devicesHint: "Gestiona las sesiones activas",
    rights: "© 2026 Todos los derechos reservados",
  },
}

export const messages = { pt, en, es } as const

export type Messages = typeof pt

export function translate(locale: Locale, path: string): string {
  const parts = path.split(".")
  let node: unknown = messages[locale]
  for (const part of parts) {
    if (!node || typeof node !== "object" || !(part in node)) {
      node = messages.pt
      for (const fallback of parts) {
        if (!node || typeof node !== "object" || !(fallback in node)) return path
        node = (node as Record<string, unknown>)[fallback]
      }
      break
    }
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === "string" ? node : path
}
