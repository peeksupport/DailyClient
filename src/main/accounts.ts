import { join } from 'path'
import { shell } from 'electron'
import type { Account } from '@shared/types'
import { P } from './paths'
import { readSecure, writeSecure } from './secure-store'
import { getSettings } from './settings'
import { DEFAULT_MS_CLIENT_ID } from '@shared/constants'
import { securityLog } from './logger'
import { broadcast } from './ipc'
import { interactiveLogin, minecraftLogin, refreshTokens } from './auth/microsoft'

interface Stored { id: string; name: string; skinUrl?: string; refreshToken: string; mcToken?: string; mcExpiresAt?: number; lastLogin: number }
interface Store { active?: string; accounts: Stored[] }
const file = () => join(P.config, 'accounts.enc')
let cache: Store | null = null
const load = () => (cache ??= readSecure<Store>(file(), { accounts: [] }))
const save = () => writeSecure(file(), load())
const pub = (a: Stored): Account => ({ id: a.id, name: a.name, skinUrl: a.skinUrl, active: load().active === a.id, lastLogin: a.lastLogin })

export const listAccounts = (): Account[] => load().accounts.map(pub)

export async function login(): Promise<Account> {
  try {
    const t = await interactiveLogin(getSettings().msClientId || DEFAULT_MS_CLIENT_ID)
    const mc = await minecraftLogin(t.access_token)
    const st = load()
    const prev = st.accounts.find((a) => a.id === mc.uuid)
    const rec: Stored = { id: mc.uuid, name: mc.name, skinUrl: mc.skinUrl, refreshToken: t.refresh_token ?? prev?.refreshToken ?? '', mcToken: mc.accessToken, mcExpiresAt: mc.expiresAt, lastLogin: Date.now() }
    st.accounts = [...st.accounts.filter((a) => a.id !== rec.id), rec]
    st.active = rec.id
    save()
    securityLog('info', 'LOGIN_OK', `Sesión iniciada: ${rec.name}`)
    broadcast('accounts-changed', null)
    return pub(rec)
  } catch (e) {
    securityLog('warn', 'LOGIN_FAIL', `Inicio de sesión fallido: ${(e as Error).message}`)
    throw e
  }
}
export interface ActiveSession { accessToken: string; uuid: string; name: string }
export async function getSession(): Promise<ActiveSession> {
  const st = load()
  const a = st.accounts.find((x) => x.id === st.active)
  if (!a) throw new Error('Inicia sesión con tu cuenta de Microsoft para continuar')
  if (a.mcToken && a.mcExpiresAt && a.mcExpiresAt - Date.now() > 5 * 60_000) return { accessToken: a.mcToken, uuid: a.id, name: a.name }
  try {
    const t = await refreshTokens(getSettings().msClientId || DEFAULT_MS_CLIENT_ID, a.refreshToken)
    const mc = await minecraftLogin(t.access_token)
    Object.assign(a, { refreshToken: t.refresh_token ?? a.refreshToken, mcToken: mc.accessToken, mcExpiresAt: mc.expiresAt, name: mc.name, skinUrl: mc.skinUrl })
    save()
    return { accessToken: mc.accessToken, uuid: a.id, name: a.name }
  } catch (e) {
    securityLog('warn', 'REFRESH_FAIL', `No se pudo renovar la sesión de ${a.name}`)
    throw e
  }
}
export function setSkin(id: string, skinUrl?: string): void {
  const a = load().accounts.find((x) => x.id === id)
  if (!a || !skinUrl || a.skinUrl === skinUrl) return
  a.skinUrl = skinUrl; save(); broadcast('accounts-changed', null)
}
export function select(id: string): void {
  const st = load()
  if (st.accounts.some((a) => a.id === id)) { st.active = id; save(); broadcast('accounts-changed', null) }
}
export function remove(id: string): void {
  const st = load()
  st.accounts = st.accounts.filter((a) => a.id !== id)
  if (st.active === id) st.active = st.accounts[0]?.id
  save(); securityLog('info', 'SESSION_REMOVED', 'Sesión local eliminada'); broadcast('accounts-changed', null)
}
/** Cierra la sesión local y abre la página oficial de Microsoft para revocar el consentimiento de la app. */
export async function revoke(id: string): Promise<void> {
  remove(id)
  await shell.openExternal('https://account.live.com/consent/Manage')
}
