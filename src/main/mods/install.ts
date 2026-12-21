import { copyFileSync, mkdirSync, renameSync, rmSync } from 'fs'
import { randomUUID } from 'crypto'
import { basename, join } from 'path'
import type { InstallInput, InstalledFile, ProjectType } from '@shared/types'
import { P, gameDir, safeJoin } from '../paths'
import { getInstance } from '../instances'
import { getSettings } from '../settings'
import { download } from '../net'
import { scanArchive } from '../zip'
import { loadLock, saveLock } from '../integrity'
import { importMrpackFromPath } from '../exchange'
import { securityLog } from '../logger'
import { broadcast } from '../ipc'
import { resolveFile } from './providers'

const FOLDER: Record<Exclude<ProjectType, 'modpack'>, string> = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' }
function cleanName(n: string, type: Exclude<ProjectType, 'modpack'>): string {
  const b = basename(n).replace(/[^\w.\-+ ()\[\]]/g, '_').slice(0, 120)
  if (!/\.(jar|zip)$/i.test(b)) throw new Error('Tipo de archivo no permitido')
  if (type === 'mod' && !/\.jar$/i.test(b)) throw new Error('Un mod debe ser un .jar')
  return b
}
async function installModpack(input: InstallInput): Promise<InstalledFile[]> {
  if (input.provider !== 'modrinth') throw new Error('Los modpacks de CurseForge aún no son compatibles. Usa Modrinth.')
  const rf = await resolveFile('modrinth', input.projectId, 'modpack', '', 'vanilla', '')
  if (!/\.mrpack$/i.test(rf.fileName)) throw new Error('Este modpack no tiene un archivo .mrpack compatible')
  const tmp = join(P.tmp, randomUUID() + '.mrpack'); const pid = `install:modpack:${input.projectId}`
  broadcast('progress', { id: pid, label: `Descargando ${rf.title}`, current: 0, total: 1 })
  const { sha256 } = await download(rf.url, tmp, { sha1: rf.sha1, sha512: rf.sha512, maxBytes: 1024 ** 3, onProgress: (c, t) => broadcast('progress', { id: pid, label: `Descargando ${rf.title}`, current: c, total: t || c }) })
  try {
    broadcast('progress', { id: pid, label: `Instalando ${rf.title}…`, current: 0, total: 0 })
    const inst = await importMrpackFromPath(tmp)
    return [{ path: '', name: inst.name, type: 'modpack', sha256, provider: 'modrinth' }]
  } finally { rmSync(tmp, { force: true }); broadcast('progress', { id: pid, label: rf.title, current: 1, total: 1, done: true }) }
}
export async function installProject(input: InstallInput, depth = 0, seen = new Set<string>()): Promise<InstalledFile[]> {
  if (input.type === 'modpack') return installModpack(input)
  const ptype = input.type
  const key = `${input.provider}:${input.projectId}`
  if (seen.has(key) || depth > 3) return []
  seen.add(key)
  const inst = getInstance(input.instanceId)
  const rf = await resolveFile(input.provider, input.projectId, ptype, inst.mcVersion, inst.loader, getSettings().curseforgeKey)
  const name = cleanName(rf.fileName, ptype)
  const rel = `${FOLDER[ptype]}/${name}`
  const dest = safeJoin(gameDir(inst.id), rel)
  const tmp = join(P.tmp, randomUUID() + '.dl')
  const pid = `install:${key}`
  broadcast('progress', { id: pid, label: `Descargando ${rf.title}`, current: 0, total: 1 })
  const { sha256 } = await download(rf.url, tmp, {
    sha1: rf.sha1, sha512: rf.sha512,
    onProgress: (c, t) => broadcast('progress', { id: pid, label: `Descargando ${rf.title}`, current: c, total: t || c })
  })
  const scan = scanArchive(tmp, ptype)
  if (!scan.ok) { rmSync(tmp, { force: true }); securityLog('critical', 'SCAN_BLOCKED', `${rf.title}: ${scan.error}`); throw new Error(`${rf.title} bloqueado: ${scan.error}`) }
  if (scan.warnings.length) securityLog('warn', 'SCAN_WARN', `${rf.title}: ${scan.warnings.join('; ')}`)
  mkdirSync(join(gameDir(inst.id), FOLDER[ptype]), { recursive: true })
  try { renameSync(tmp, dest) } catch { copyFileSync(tmp, dest); rmSync(tmp, { force: true }) }
  const { lock, valid } = loadLock(inst.id)
  if (!valid) { rmSync(tmp, { force: true }); rmSync(dest, { force: true }); throw new Error('El registro de integridad no es válido. Repara la instancia (Ajustes → Verificar integridad) antes de instalar.') }
  // Sin duplicados: si el mismo proyecto ya estaba instalado (otra versión), se reemplaza
  for (const [k, e] of Object.entries(lock.files)) if (k !== rel && e.projectId === input.projectId && e.provider === input.provider && e.type === ptype) { rmSync(safeJoin(gameDir(inst.id), k), { force: true }); delete lock.files[k] }
  const m = depth === 0 ? input.meta : undefined; const safeUrl = (u?: string) => (u && /^https:\/\/(cdn\.modrinth\.com|media\.forgecdn\.net|media\.curseforge\.com)\//.test(u) ? u : undefined)
  lock.files[rel] = { sha256, url: rf.url, name, type: ptype, provider: input.provider, projectId: input.projectId, title: rf.title, version: rf.version, author: m?.author?.slice(0, 80), description: m?.description?.slice(0, 300), iconUrl: safeUrl(m?.iconUrl), categories: m?.categories?.slice(0, 8).map((c) => String(c).slice(0, 30)) }
  saveLock(inst.id, lock)
  broadcast('progress', { id: pid, label: rf.title, current: 1, total: 1, done: true })
  const out: InstalledFile[] = [{ path: rel, name, type: ptype, sha256, provider: input.provider }]
  if (ptype === 'mod') for (const d of rf.deps) { try { out.push(...(await installProject({ ...input, projectId: d }, depth + 1, seen))) } catch (e) { securityLog('warn', 'DEP_FAIL', `Dependencia no instalada: ${(e as Error).message}`) } }
  return out
}
