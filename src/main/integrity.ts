import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto'
import { createReadStream, existsSync, readFileSync, readdirSync, statSync, writeFileSync, rmSync } from 'fs'
import { join } from 'path'
import type { IntegrityIssue, Provider, ProjectType } from '@shared/types'
import { P, gameDir, instanceDir, safeJoin } from './paths'
import { readSecure, writeSecure } from './secure-store'
import { download } from './net'
import { securityLog } from './logger'
import { scanArchive } from './zip'
import { getInstance } from './instances'
import { versionMeta } from './versions'

export interface LockEntry { sha256: string; url: string; name: string; type: Exclude<ProjectType, 'modpack'>; provider?: Provider; projectId?: string; title?: string; version?: string; author?: string; description?: string; iconUrl?: string; categories?: string[] }
export interface Lock { files: Record<string, LockEntry> }
const keyFile = () => join(P.config, 'integrity.key.enc')
function hmacKey(): Buffer {
  const k = readSecure<{ key?: string }>(keyFile(), {})
  if (k.key) return Buffer.from(k.key, 'hex')
  const key = randomBytes(32); writeSecure(keyFile(), { key: key.toString('hex') }); return key
}
const lockPath = (id: string) => join(instanceDir(id), 'instance.lock.json')
const sig = (body: string) => createHmac('sha256', hmacKey()).update(body).digest('hex')

/** El registro de hashes vive FUERA de la carpeta del juego y está firmado con HMAC (clave protegida por DPAPI). */
export function loadLock(id: string): { lock: Lock; valid: boolean } {
  const p = lockPath(id)
  if (!existsSync(p)) return { lock: { files: {} }, valid: true }
  try {
    const { body, mac } = JSON.parse(readFileSync(p, 'utf8'))
    const a = Buffer.from(sig(body)), b = Buffer.from(String(mac))
    return { lock: JSON.parse(body), valid: a.length === b.length && timingSafeEqual(a, b) }
  } catch { return { lock: { files: {} }, valid: false } }
}
export function saveLock(id: string, lock: Lock): void {
  const body = JSON.stringify(lock)
  writeFileSync(lockPath(id), JSON.stringify({ body, mac: sig(body) }))
}
export const sha256File = (p: string) => hashFile(p, 'sha256')
// Caché de hashes: solo se vuelve a leer un archivo si cambió su tamaño o fecha de modificación (verificación casi instantánea).
type HC = { s: number; m: number; h: string }
const hc = new Map<string, HC>(); let hcLoaded = false; let hcTimer: NodeJS.Timeout | null = null
const hcFile = () => join(P.config, 'hash-cache.json')
function hcLoad() { if (hcLoaded) return; hcLoaded = true; try { for (const [k, v] of Object.entries(JSON.parse(readFileSync(hcFile(), 'utf8')) as Record<string, HC>)) hc.set(k, v) } catch { /* noop */ } }
function hcSave() { if (hcTimer) return; hcTimer = setTimeout(() => { hcTimer = null; try { if (hc.size > 20000) hc.clear(); writeFileSync(hcFile(), JSON.stringify(Object.fromEntries(hc))) } catch { /* noop */ } }, 2000) }
function rawHash(p: string, algo: string): Promise<string> {
  return new Promise((res, rej) => { const h = createHash(algo); const s = createReadStream(p); s.on('data', (c) => h.update(c)); s.on('error', rej); s.on('end', () => res(h.digest('hex'))) })
}
export async function hashFile(p: string, algo: 'sha256' | 'sha1' = 'sha256'): Promise<string> {
  hcLoad(); const st = statSync(p); const k = `${algo}|${p}`; const c = hc.get(k)
  if (c && c.s === st.size && c.m === st.mtimeMs) return c.h
  const h = await rawHash(p, algo); hc.set(k, { s: st.size, m: st.mtimeMs, h }); hcSave(); return h
}
async function pmap<T>(items: T[], fn: (x: T) => Promise<void>, limit = 8): Promise<void> {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => { while (i < items.length) await fn(items[i++]) }))
}
const FOLDERS = ['mods', 'resourcepacks', 'shaderpacks']

export async function verifyInstance(id: string): Promise<IntegrityIssue[]> {
  const issues: IntegrityIssue[] = []
  const dir = gameDir(id)
  const { lock, valid } = loadLock(id)
  if (!valid) { issues.push({ path: 'instance.lock.json', kind: 'tampered', detail: 'El registro de integridad fue modificado o es ilegible' }); securityLog('critical', 'LOCK_TAMPERED', 'Registro de integridad inválido') }
  await pmap(Object.entries(lock.files), async ([rel, e]) => {
    const abs = safeJoin(dir, rel)
    if (!existsSync(abs)) issues.push({ path: rel, kind: 'missing' })
    else if ((await sha256File(abs)) !== e.sha256) { issues.push({ path: rel, kind: 'modified', detail: 'El hash no coincide con el original' }); securityLog('warn', 'FILE_MODIFIED', `Archivo modificado: ${rel}`) }
  })
  for (const f of FOLDERS) {
    const d = join(dir, f); if (!existsSync(d)) continue
    for (const name of readdirSync(d)) {
      const rel = `${f}/${name}`
      if (lock.files[rel] || !/\.(jar|zip)$/i.test(name)) continue
      const scan = scanArchive(join(d, name), f === 'mods' ? 'mod' : 'resourcepack')
      issues.push(!scan.ok ? { path: rel, kind: 'suspicious', detail: scan.error } : { path: rel, kind: 'unknown', detail: scan.warnings[0] ?? 'Archivo añadido manualmente' })
    }
  }
  issues.push(...(await verifyGame(getInstance(id).mcVersion)))
  return issues
}
/** Cliente y librerías de Minecraft ya descargados: se comparan con los SHA-1 oficiales de Mojang. */
async function verifyGame(mc: string): Promise<IntegrityIssue[]> {
  try {
    const meta = await versionMeta(mc); const out: IntegrityIssue[] = []
    const jar = join(P.game, 'versions', mc, `${mc}.jar`); const want = meta.downloads?.client?.sha1
    if (want && existsSync(jar) && (await hashFile(jar, 'sha1')) !== want) out.push({ path: `game:versions/${mc}/${mc}.jar`, kind: 'modified', detail: 'Cliente de Minecraft alterado' })
    await pmap((meta.libraries ?? []) as any[], async (l) => {
      const a = l.downloads?.artifact; if (!a?.path || !a.sha1) return
      let p: string; try { p = safeJoin(join(P.game, 'libraries'), a.path) } catch { return }
      if (existsSync(p) && (await hashFile(p, 'sha1')) !== a.sha1) out.push({ path: `game:libraries/${a.path}`, kind: 'modified', detail: 'Librería alterada' })
    })
    return out
  } catch { return [] } // sin red ni copia local: se omite
}
/** Auto-reparación: re-descarga (con verificación de hash) los archivos perdidos o modificados. */
export async function repairInstance(id: string): Promise<IntegrityIssue[]> {
  const dir = gameDir(id)
  const issues = await verifyInstance(id)
  if (issues.some((i) => i.kind === 'tampered')) { rmSync(lockPath(id), { force: true }); securityLog('warn', 'LOCK_RESET', 'Registro de integridad reiniciado'); return verifyInstance(id) }
  for (const i of issues.filter((x) => x.path.startsWith('game:'))) { rmSync(safeJoin(P.game, i.path.slice(5)), { force: true }); securityLog('info', 'GAME_FILE_RESET', `Se re-descargará: ${i.path.slice(5)}`) }
  const { lock } = loadLock(id)
  for (const i of issues.filter((x) => (x.kind === 'missing' || x.kind === 'modified') && !x.path.startsWith('game:'))) {
    const e = lock.files[i.path]; if (!e) continue
    if (!e.url) { delete lock.files[i.path]; saveLock(id, lock); continue } // añadido desde el PC: nunca se borra el archivo
    rmSync(safeJoin(dir, i.path), { force: true })
    await download(e.url, safeJoin(dir, i.path), { sha256: e.sha256 })
    securityLog('info', 'FILE_REPAIRED', `Reparado: ${i.path}`)
  }
  return verifyInstance(id)
}
