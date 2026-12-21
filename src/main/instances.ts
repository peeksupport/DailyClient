import { randomUUID } from 'crypto'
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync, writeFileSync, copyFileSync } from 'fs'
import { dirname, join, extname } from 'path'
import { app, BrowserWindow, dialog, shell } from 'electron'
import type { CreateInstanceInput, Instance, InstancePatch, SessionInfo } from '@shared/types'
import { P, assertId, gameDir, instanceDir, isInside } from './paths'
import { getSettings } from './settings'
import { broadcast } from './ipc'

const jf = (id: string) => join(instanceDir(id), 'instance.json')
export function getInstance(id: string): Instance {
  try { return JSON.parse(readFileSync(jf(id), 'utf8')) as Instance } catch { throw new Error('La instancia no existe') }
}
const save = (i: Instance) => { writeFileSync(jf(i.id), JSON.stringify(i, null, 2)); broadcast('instances-changed', null) }

export function listInstances(): Instance[] {
  if (!existsSync(P.instances)) return []
  const out: Instance[] = []
  for (const d of readdirSync(P.instances)) { try { out.push(getInstance(d)) } catch { /* carpeta ajena */ } }
  return out.sort((a, b) => (b.lastPlayed ?? b.createdAt) - (a.lastPlayed ?? a.createdAt))
}
export function validateName(n: unknown): string {
  const s = String(n ?? '').trim().slice(0, 40)
  if (!s) throw new Error('Pon un nombre a la instancia')
  return s
}
function uniqueName(base: string): string {
  const used = new Set(listInstances().map((i) => i.name.toLowerCase())); let n = base
  for (let k = 2; used.has(n.toLowerCase()); k++) n = `${base.slice(0, 34)} (${k})`
  return n
}
export function createInstance(input: CreateInstanceInput, extra: Partial<Instance> = {}): Instance {
  if (!/^[\w.\-+ ]{1,64}$/.test(input.mcVersion) || !['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'].includes(input.loader)) throw new Error('Versión o loader inválido')
  const id = randomUUID()
  const inst: Instance = {
    id, name: uniqueName(validateName(input.name)), mcVersion: input.mcVersion, loader: input.loader,
    ramMb: Math.min(65536, Math.max(1024, input.ramMb ?? getSettings().defaultRamMb)), jvmArgs: '',
    createdAt: Date.now(), playtimeMs: 0, hue: Math.floor(Math.random() * 360), ...extra
  }
  for (const d of ['mods', 'config', 'resourcepacks', 'shaderpacks']) mkdirSync(join(gameDir(id), d), { recursive: true })
  save(inst); return inst
}
export function updateInstance(id: string, p: InstancePatch): Instance {
  const i = getInstance(id)
  if (p.name !== undefined) i.name = validateName(p.name)
  if (p.ramMb !== undefined) i.ramMb = Math.min(65536, Math.max(1024, Math.round(p.ramMb)))
  if (p.jvmArgs !== undefined) i.jvmArgs = String(p.jvmArgs).slice(0, 2000)
  if (p.server !== undefined) {
    const s = String(p.server).trim()
    if (s && !/^[A-Za-z0-9.\-]{1,253}(:\d{1,5})?$/.test(s)) throw new Error('Servidor inválido. Usa el formato host o host:puerto')
    i.server = s || undefined
  }
  save(i); return i
}
export function patchInternal(id: string, p: Partial<Instance>): void { save({ ...getInstance(id), ...p }) }
export function deleteInstance(id: string): void {
  const d = instanceDir(id)
  if (!isInside(P.instances, d)) throw new Error('Ruta inválida')
  rmSync(d, { recursive: true, force: true }); broadcast('instances-changed', null)
}
export function duplicateInstance(id: string): Instance {
  const src = getInstance(id), nid = randomUUID()
  cpSync(instanceDir(id), instanceDir(nid), { recursive: true })
  const copy = { ...src, id: nid, name: `${src.name} (copia)`.slice(0, 40), createdAt: Date.now(), lastPlayed: undefined, playtimeMs: 0 }
  save(copy); return copy
}
/** Acceso directo en el escritorio que abre DailyClient y lanza esta instancia directamente. */
export function createShortcut(id: string): string {
  const inst = getInstance(id)
  const p = join(app.getPath('desktop'), `${inst.name.replace(/[\\/:*?"<>|]/g, '_')}.lnk`)
  if (!shell.writeShortcutLink(p, 'create', { target: process.execPath, args: `--launch=${id}`, cwd: dirname(process.execPath), description: `Jugar ${inst.name} con DailyClient`, icon: process.execPath, iconIndex: 0 })) throw new Error('No se pudo crear el acceso directo')
  return p
}
export async function setBackground(id: string): Promise<boolean> {
  assertId(id)
  const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow()!, { title: 'Fondo de la instancia', filters: [{ name: 'Imagen', extensions: ['png', 'jpg', 'jpeg', 'webp'] }], properties: ['openFile'] })
  if (r.canceled || !r.filePaths[0]) return false
  const ext = extname(r.filePaths[0]).toLowerCase()
  if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) throw new Error('Formato no admitido')
  const buf = readFileSync(r.filePaths[0])
  if (buf.length > 8_000_000) throw new Error('La imagen supera 8 MB')
  for (const e of ['.png', '.jpg', '.jpeg', '.webp']) rmSync(join(instanceDir(id), 'background' + e), { force: true })
  copyFileSync(r.filePaths[0], join(instanceDir(id), 'background' + ext))
  patchInternal(id, { hasBackground: true }); return true
}
export function getBackground(id: string): string | null {
  for (const [e, m] of [['.png', 'png'], ['.jpg', 'jpeg'], ['.jpeg', 'jpeg'], ['.webp', 'webp']]) {
    const p = join(instanceDir(id), 'background' + e)
    if (existsSync(p)) return `data:image/${m};base64,` + readFileSync(p).toString('base64')
  }
  return null
}

// ---- Historial de sesiones (estadísticas de la instancia) y registro del juego ----
const sf = (id: string) => join(instanceDir(id), 'sessions.json')
export function getSessions(id: string): SessionInfo[] { try { return JSON.parse(readFileSync(sf(id), 'utf8')) } catch { return [] } }
export function addSession(id: string, s: number, e: number): void {
  if (e - s < 5000) return // ignora aperturas accidentales
  try { writeFileSync(sf(id), JSON.stringify([...getSessions(id), { s, e }].slice(-3000))) } catch { /* noop */ }
}
/** Últimos 300 KB de logs/latest.log del juego. */
export function readInstanceLog(id: string): string {
  const p = join(gameDir(id), 'logs', 'latest.log'); if (!existsSync(p)) return ''
  const size = statSync(p).size, len = Math.min(size, 300_000), buf = Buffer.alloc(len), fd = openSync(p, 'r')
  try { readSync(fd, buf, 0, len, size - len) } finally { closeSync(fd) }
  return buf.toString('utf8')
}
