import { app, shell } from 'electron'
import { createPublicKey, verify } from 'crypto'
import { spawn } from 'child_process'
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { UpdateChannel, UpdateInfo } from '@shared/types'
import { UPDATE_CONFIG, updateBase } from '@shared/constants'
import { P } from './paths'
import { HttpError, download, getJson, request } from './net'
import { getSettings } from './settings'
import { securityLog } from './logger'
import { broadcast } from './ipc'

interface Release { channel: UpdateChannel; version: string; url: string; sha256: string; size: number; notes: string; signed: boolean; previous?: { version: string; url: string; sha256: string } }
let pending: Release | null = null
export const updatesConfigured = () => !!UPDATE_CONFIG.repo
export const updatesSigned = () => !!(UPDATE_CONFIG.publicKeys.stable || UPDATE_CONFIG.publicKeys.beta)
const num = (v: string) => v.split(/[.-]/).map((n) => parseInt(n, 10) || 0)
const newer = (a: string, b: string) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) { if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0) } return false }

/** Modo firmado: latest.json + firma Ed25519 verificada con la clave pública del canal ANTES de confiar en nada. */
async function signedRelease(ch: UpdateChannel, pub: string): Promise<Release> {
  const base = updateBase(ch)
  const [m, s] = await Promise.all([request(`${base}/latest.json`), request(`${base}/latest.json.sig`)])
  if (!m.ok || !s.ok) throw new Error('No se pudo contactar con el servidor de actualizaciones')
  const body = Buffer.from(await m.arrayBuffer()); const sig = Buffer.from((await s.text()).trim(), 'base64')
  if (!verify(null, body, createPublicKey({ key: Buffer.from(pub, 'base64'), format: 'der', type: 'spki' }), sig)) {
    securityLog('critical', 'UPDATE_BAD_SIG', 'Firma de actualización inválida: ignorada'); throw new Error('La firma de la actualización no es válida. Se ha descartado.')
  }
  const rel = JSON.parse(body.toString('utf8')) as Release
  if (rel.channel !== ch) throw new Error('Canal de actualización incorrecto')
  return { ...rel, signed: true }
}
/** Modo por hash: Release pública de GitHub (HTTPS) + SHA-256 publicado junto al instalador. Funciona sin configurar claves. */
async function githubRelease(ch: UpdateChannel): Promise<Release> {
  const j = await getJson<any>(`https://api.github.com/repos/${UPDATE_CONFIG.repo}/releases/${ch === 'stable' ? 'latest' : 'tags/beta'}`, { Accept: 'application/vnd.github+json' }).catch((e) => {
    if (e instanceof HttpError && e.status === 404) throw new Error(ch === 'stable' ? 'Aún no hay ninguna versión publicada en GitHub.' : 'Aún no hay ninguna versión beta publicada.')
    throw e
  })
  const asset = (j.assets ?? []).find((a: any) => /^DailyClient-Setup-.*\.exe$/i.test(a.name))
  if (!asset) throw new Error('La Release publicada no contiene el instalador')
  let sha = String(asset.digest ?? '').replace(/^sha256:/i, '').toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(sha)) {
    const sums = (j.assets ?? []).find((a: any) => a.name === 'SHA256SUMS.txt')
    if (sums) { const t = await (await request(sums.browser_download_url)).text(); sha = (t.match(new RegExp(`([A-Fa-f0-9]{64})[^\\n]*${asset.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))?.[1] ?? '').toLowerCase() }
  }
  if (!/^[0-9a-f]{64}$/.test(sha)) throw new Error('No se pudo obtener el hash del instalador')
  return { channel: ch, version: String(j.tag_name).replace(/^v/i, ''), url: asset.browser_download_url, sha256: sha, size: asset.size, notes: String(j.body ?? '').slice(0, 4000), signed: false }
}
export async function checkUpdates(): Promise<UpdateInfo | null> {
  if (!UPDATE_CONFIG.repo) throw new Error('Las actualizaciones aún no están configuradas (falta el repositorio de GitHub)')
  const ch = getSettings().updateChannel; const pub = UPDATE_CONFIG.publicKeys[ch]
  const rel = pub ? await signedRelease(ch, pub) : await githubRelease(ch)
  pending = rel
  const isNewer = newer(rel.version, app.getVersion())
  if (!isNewer && !rel.previous) return null
  return { version: rel.version, notes: rel.notes, size: rel.size, channel: ch, hasPrevious: !!rel.previous, newer: isNewer, signed: rel.signed }
}
/** Descarga, verifica SHA-256 y ejecuta el instalador en silencio. `rollback` instala la versión anterior firmada. */
export async function installUpdate(rollback: boolean): Promise<void> {
  if (process.env.PORTABLE_EXECUTABLE_DIR) { await shell.openExternal(`https://github.com/${UPDATE_CONFIG.repo}/releases/latest`); return } // la versión portable no se auto-actualiza
  if (!pending) await checkUpdates()
  const r = pending; if (!r) throw new Error('No hay actualización disponible')
  const t = rollback ? r.previous : r
  if (!t) throw new Error('No hay versión anterior disponible')
  if (!/^[\w.\-]{1,30}$/.test(t.version)) throw new Error('Versión de actualización no válida')
  const dest = join(P.updates, `DailyClient-Setup-${t.version}.exe`)
  await download(t.url, dest, { sha256: t.sha256, onProgress: (c, tot) => broadcast('progress', { id: 'update', label: `Descargando ${t.version}`, current: c, total: tot || c }) })
  broadcast('progress', { id: 'update', label: 'Listo', current: 1, total: 1, done: true })
  writeFileSync(join(P.updates, 'pending.json'), JSON.stringify({ to: t.version, ts: Date.now() })) // marca para detectar actualizaciones fallidas
  securityLog('info', 'UPDATE_APPLY', `${rollback ? 'Rollback' : 'Actualización'} a ${t.version} verificada`)
  // Instalación silenciosa por usuario (sin UAC) y reapertura automática de DailyClient
  spawn(dest, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref()
  app.quit()
}
/** Al arrancar: si la actualización pendiente no cambió la versión, avisa para reintentar o volver atrás. */
export function checkPendingUpdate(): void {
  const f = join(P.updates, 'pending.json')
  if (!existsSync(f)) return
  try {
    const p = JSON.parse(readFileSync(f, 'utf8')); rmSync(f, { force: true })
    if (p.to === app.getVersion()) securityLog('info', 'UPDATE_OK', `Actualizado a ${p.to}`)
    else securityLog('warn', 'UPDATE_FAILED', `La actualización a ${p.to} no se completó. Reinténtala o vuelve a la versión anterior en Ajustes → Actualizaciones.`)
  } catch { rmSync(f, { force: true }) }
  try { for (const n of readdirSync(P.updates)) if (/\.exe$/i.test(n)) rmSync(join(P.updates, n), { force: true }) } catch { /* noop */ }
}
