import http from 'http'
import { createHash, randomBytes } from 'crypto'
import { shell } from 'electron'
import { HttpError, getJson, request } from '../net'

const AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0'
const SCOPE = 'XboxLive.signin offline_access'
export class AuthError extends Error {}

interface Tokens { access_token: string; refresh_token?: string; expires_in: number }
async function tokenRequest(form: Record<string, string>): Promise<Tokens> {
  const res = await request(`${AUTH}/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(form).toString()
  })
  const json: any = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (json.error === 'invalid_grant') throw new AuthError('La sesión expiró o fue revocada. Vuelve a iniciar sesión.')
    throw new AuthError(String(json.error_description ?? `Error de Microsoft (${res.status})`).split('\r')[0])
  }
  return json
}

/** Servidor loopback efímero (127.0.0.1) para recibir el código OAuth. Nunca se piden credenciales dentro del cliente. */
function listenForCode(state: string): Promise<{ port: number; code: Promise<string> }> {
  return new Promise((resolveStart, rejectStart) => {
    let ok!: (c: string) => void, fail!: (e: Error) => void
    const code = new Promise<string>((res, rej) => { ok = res; fail = rej })
    code.catch(() => undefined)
    const page = (msg: string) => `<!doctype html><meta charset=utf-8><title>DailyClient</title><body style="font-family:system-ui;background:#0a0e13;color:#eaf0f7;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h2>${msg}</h2><p style="color:#a3b1c2">Ya puedes cerrar esta pestaña y volver a DailyClient.</p></div>`
    const server = http.createServer((req, res) => {
      const u = new URL(req.url ?? '/', 'http://localhost')
      if (u.pathname !== '/') { res.writeHead(404).end(); return }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Cache-Control': 'no-store' })
      const c = u.searchParams.get('code')
      if (u.searchParams.get('error')) { res.end(page('No se pudo iniciar sesión')); fail(new AuthError('Inicio de sesión cancelado o rechazado')) }
      else if (!c || u.searchParams.get('state') !== state) { res.end(page('Solicitud no válida')); fail(new AuthError('Respuesta de inicio de sesión inválida')) }
      else { res.end(page('Sesión iniciada')); ok(c) }
    })
    server.once('error', rejectStart)
    server.listen(0, '127.0.0.1', () => {
      const timer = setTimeout(() => fail(new AuthError('Tiempo de espera agotado')), 5 * 60_000)
      code.finally(() => { clearTimeout(timer); server.close() }).catch(() => undefined)
      resolveStart({ port: (server.address() as { port: number }).port, code })
    })
  })
}

/** OAuth 2.0 Authorization Code + PKCE contra el login oficial de Microsoft (soporta 2FA/MFA). */
export async function interactiveLogin(clientId: string): Promise<Tokens> {
  if (!clientId) throw new AuthError('Falta el Client ID de Azure. Configúralo en Ajustes → Cuentas.')
  const verifier = randomBytes(48).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const state = randomBytes(16).toString('base64url')
  const srv = await listenForCode(state)
  const redirect = `http://localhost:${srv.port}`
  await shell.openExternal(`${AUTH}/authorize?` + new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: redirect, scope: SCOPE, state,
    code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account'
  }))
  const code = await srv.code
  return tokenRequest({ client_id: clientId, grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier, scope: SCOPE })
}
export const refreshTokens = (clientId: string, rt: string) =>
  tokenRequest({ client_id: clientId, grant_type: 'refresh_token', refresh_token: rt, scope: SCOPE })

const XERR: Record<number, string> = {
  2148916233: 'Esta cuenta Microsoft no tiene perfil de Xbox. Crea uno en xbox.com e inténtalo otra vez.',
  2148916235: 'Xbox Live no está disponible en tu país.',
  2148916236: 'La cuenta necesita verificación de adulto.', 2148916237: 'La cuenta necesita verificación de adulto.',
  2148916238: 'Cuenta de menor: debe pertenecer a una Familia de Microsoft.'
}
async function xPost(url: string, body: unknown): Promise<any> {
  const res = await request(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Accept: 'application/json' } })
  const json: any = await res.json().catch(() => ({}))
  if (!res.ok) throw new AuthError(XERR[json.XErr] ?? `Error de autenticación Xbox/Minecraft (${res.status})`)
  return json
}

export interface McSession { accessToken: string; expiresAt: number; uuid: string; name: string; skinUrl?: string }
export async function minecraftLogin(msAccess: string): Promise<McSession> {
  const xbl = await xPost('https://user.auth.xboxlive.com/user/authenticate', {
    Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: `d=${msAccess}` },
    RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT'
  })
  const xsts = await xPost('https://xsts.auth.xboxlive.com/xsts/authorize', {
    Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.Token] }, RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT'
  })
  const mc = await xPost('https://api.minecraftservices.com/authentication/login_with_xbox', {
    identityToken: `XBL3.0 x=${xsts.DisplayClaims.xui[0].uhs};${xsts.Token}`
  }).catch((e: Error) => {
    if (/\(40[13]\)/.test(e.message)) throw new AuthError('Mojang aún no aprobó tu app de Azure para la API de Minecraft. Solicítalo en https://aka.ms/AppRegInfo y espera la confirmación.')
    throw e
  })
  const auth = { Authorization: `Bearer ${mc.access_token}` }
  const ent: any = await getJson('https://api.minecraftservices.com/entitlements/mcstore', auth)
  if (!ent.items?.some((i: any) => /game_minecraft|product_minecraft/.test(i.name)))
    throw new AuthError('Esta cuenta no tiene Minecraft Java Edition. DailyClient solo admite cuentas premium.')
  try {
    const p: any = await getJson('https://api.minecraftservices.com/minecraft/profile', auth)
    return { accessToken: mc.access_token, expiresAt: Date.now() + mc.expires_in * 1000, uuid: p.id, name: p.name, skinUrl: p.skins?.find((s: any) => s.state === 'ACTIVE')?.url }
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) throw new AuthError('Esta cuenta aún no tiene perfil de Minecraft. Créalo en minecraft.net.')
    throw e
  }
}
