import { Client } from '@xhayper/discord-rpc'
import { DEFAULT_DISCORD_CLIENT_ID } from '@shared/constants'
import { app } from 'electron'
import { getSettings } from './settings'

type Presence = { kind: 'idle' } | { kind: 'playing'; name: string; detail: string; since: number }
let presence: Presence = { kind: 'idle' }
let client: Client | null = null, ready = false, curId = '', retry: NodeJS.Timeout | null = null

function apply(): void {
  if (!client || !ready) return
  const lg = getSettings().language; const en = lg === 'en' || (lg === 'auto' && !app.getLocale().toLowerCase().startsWith('es'))
  const base = { largeImageKey: 'logo', largeImageText: 'DailyClient' }
  const act = presence.kind === 'playing'
    ? { ...base, details: `${en ? 'Playing' : 'Jugando'} ${presence.name}`, state: presence.detail, startTimestamp: presence.since }
    : { ...base, details: en ? 'In the launcher' : 'En el launcher', state: en ? 'Choosing an instance' : 'Eligiendo instancia' }
  client.user?.setActivity(act).catch(() => undefined)
}
export function setPresence(p: Presence): void { presence = p; apply() }
export async function shutdownRpc(): Promise<void> {
  if (retry) clearTimeout(retry); retry = null; ready = false
  const c = client; client = null; curId = ''
  try { await c?.destroy() } catch { /* noop */ }
}
function connect(id: string): void {
  curId = id
  const c = new Client({ clientId: id }) as any
  c.on('ready', () => { ready = true; apply() })
  c.on('disconnected', () => { ready = false; schedule(id) })
  client = c
  c.login().catch(() => schedule(id))
}
function schedule(id: string): void {
  if (retry || curId !== id) return
  retry = setTimeout(async () => { retry = null; if (curId !== id) return; const old = client; client = null; try { await old?.destroy() } catch { /* noop */ } connect(id) }, 30_000)
}
/** Sincroniza el RPC con los ajustes (activar/desactivar/cambiar Client ID). Falla en silencio si Discord no está abierto. */
export async function syncRpc(): Promise<void> {
  const s = getSettings(); const id = s.discordClientId || DEFAULT_DISCORD_CLIENT_ID
  if (!s.discordRpc || !id) return shutdownRpc()
  if (client && curId === id) return apply()
  await shutdownRpc(); connect(id)
}
