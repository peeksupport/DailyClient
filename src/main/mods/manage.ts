import { existsSync, readdirSync, renameSync, rmSync, statSync } from 'fs'
import { join } from 'path'
import type { ContentIssue, ContentItem, ModProfile, ModUpdate, ProjectType } from '@shared/types'
import { readFileSync, writeFileSync } from 'fs'
import { instanceDir } from '../paths'
import { readModMeta, readPackMeta } from '../modmeta'
import { gameDir, safeJoin } from '../paths'
import { getInstance } from '../instances'
import { hashFile, loadLock, saveLock } from '../integrity'
import { postJson } from '../net'
import { installProject } from './install'
import { securityLog } from '../logger'

const DIRS: [string, Exclude<ProjectType, 'modpack'>][] = [['mods', 'mod'], ['resourcepacks', 'resourcepack'], ['shaderpacks', 'shader']]
const REL = /^(mods|resourcepacks|shaderpacks)\/[^/]+\.(jar|zip)(\.disabled)?$/i
const check = (rel: string) => { if (!REL.test(rel)) throw new Error('Ruta de contenido inválida') }
function trusted(id: string) {
  const r = loadLock(id)
  if (!r.valid) throw new Error('El registro de integridad no es válido. Repara la instancia primero.')
  return r.lock
}

export function listContent(id: string): ContentItem[] {
  const dir = gameDir(id); const { lock } = loadLock(id); const out: ContentItem[] = []
  for (const [folder, type] of DIRS) {
    const d = join(dir, folder); if (!existsSync(d)) continue
    for (const name of readdirSync(d)) {
      if (!/\.(jar|zip)(\.disabled)?$/i.test(name)) continue
      const rel = `${folder}/${name}`; const e = lock.files[rel]; let size = 0
      try { size = statSync(join(d, name)).size } catch { /* noop */ }
      const abs = join(d, name); const mm = type === 'mod' ? readModMeta(abs) : null; const pm = type === 'resourcepack' ? readPackMeta(abs) : null
      out.push({ path: rel, name: name.replace(/\.disabled$/i, ''), type, enabled: !/\.disabled$/i.test(name), size, tracked: !!e, projectId: e?.projectId,
        title: e?.title ?? mm?.name, provider: e?.provider, version: e?.version ?? mm?.version, author: e?.author ?? mm?.authors?.[0],
        description: e?.description ?? mm?.description ?? pm?.description, icon: e?.iconUrl ?? mm?.icon ?? pm?.icon, categories: e?.categories, modId: mm?.id })
    }
  }
  return out.sort((a, b) => a.type.localeCompare(b.type) || (a.title ?? a.name).localeCompare(b.title ?? b.name))
}
/** Activar/desactivar un mod = renombrar a .disabled (Minecraft lo ignora). El registro de integridad se actualiza. */
export function toggleContent(id: string, rel: string): void {
  check(rel); if (!rel.startsWith('mods/')) throw new Error('Solo se pueden desactivar mods')
  const lock = trusted(id); const dir = gameDir(id)
  const to = rel.endsWith('.disabled') ? rel.slice(0, -9) : rel + '.disabled'
  renameSync(safeJoin(dir, rel), safeJoin(dir, to))
  if (lock.files[rel]) { lock.files[to] = lock.files[rel]; delete lock.files[rel]; saveLock(id, lock) }
}
export function removeContent(id: string, rel: string): void {
  check(rel); const lock = trusted(id)
  rmSync(safeJoin(gameDir(id), rel), { force: true })
  if (lock.files[rel]) { delete lock.files[rel]; saveLock(id, lock) }
}
/** Consulta Modrinth por el hash de cada mod instalado para saber si hay una versión más nueva. */
export async function checkModUpdates(id: string): Promise<ModUpdate[]> {
  const inst = getInstance(id); const { lock } = loadLock(id); const dir = gameDir(id)
  const hashes = new Map<string, [string, { title?: string; name: string }]>()
  for (const [k, e] of Object.entries(lock.files)) {
    if (e.provider !== 'modrinth' || e.type !== 'mod' || k.endsWith('.disabled')) continue
    const abs = safeJoin(dir, k); if (existsSync(abs)) hashes.set(await hashFile(abs, 'sha1'), [k, e])
  }
  if (!hashes.size) return []
  const res = await postJson<Record<string, any>>('https://api.modrinth.com/v2/version_files/update', {
    hashes: [...hashes.keys()], algorithm: 'sha1', loaders: inst.loader === 'quilt' ? ['quilt', 'fabric'] : [inst.loader], game_versions: [inst.mcVersion]
  })
  const out: ModUpdate[] = []
  for (const [h, v] of Object.entries(res)) {
    const cur = hashes.get(h); if (!cur) continue
    const f = v.files.find((x: any) => x.primary) ?? v.files[0]
    if (f?.hashes?.sha1 && f.hashes.sha1 !== h) out.push({ path: cur[0], title: cur[1].title ?? cur[1].name, latest: v.version_number })
  }
  return out
}
export async function applyModUpdate(id: string, rel: string): Promise<void> {
  check(rel); const lock = trusted(id); const e = lock.files[rel]
  if (!e?.projectId || !e.provider) throw new Error('Este archivo no se instaló desde un catálogo; no se puede actualizar automáticamente')
  const files = await installProject({ provider: e.provider, projectId: e.projectId, type: 'mod', instanceId: id })
  if (files[0] && files[0].path !== rel) {
    rmSync(safeJoin(gameDir(id), rel), { force: true })
    const l2 = loadLock(id).lock; delete l2.files[rel]; saveLock(id, l2)
  }
  securityLog('info', 'MOD_UPDATED', `Actualizado: ${e.title ?? e.name}`)
}

export async function updateAllMods(id: string): Promise<number> {
  const ups = await checkModUpdates(id); let ok = 0; const errs: string[] = []
  for (const u of ups) { try { await applyModUpdate(id, u.path); ok++ } catch (e) { errs.push(`${u.title}: ${(e as Error).message}`) } }
  if (errs.length) throw new Error(`${ok} actualizados; fallaron: ${errs.join(' · ').slice(0, 300)}`)
  return ok
}

// ---------- Detección de incompatibilidades ----------
const nums = (v: string) => v.split('.').map((x) => parseInt(x, 10))
function cmp(a: number[], b: number[]) { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d } return 0 }
function pred(ver: number[], p: string): boolean {
  if (!p.trim() || p.trim() === '*') return true
  return p.trim().split(/\s+/).every((tok) => {
    const m = tok.match(/^(>=|<=|>|<|=|\^|~)?(.+)$/); if (!m) return true
    const op = m[1] ?? '=', raw = m[2]
    if (/[xX*]/.test(raw)) return raw.split('.').filter((x) => !/[xX*]/.test(x)).map(Number).every((n, i) => ver[i] === n)
    const v = nums(raw); if (v.some(isNaN)) return true
    switch (op) {
      case '>=': return cmp(ver, v) >= 0
      case '<=': return cmp(ver, v) <= 0
      case '>': return cmp(ver, v) > 0
      case '<': return cmp(ver, v) < 0
      case '~': return cmp(ver, v) >= 0 && cmp(ver, v.length >= 2 ? [v[0], v[1] + 1] : [v[0] + 1]) < 0
      case '^': return cmp(ver, v) >= 0 && cmp(ver, [v[0] + 1]) < 0
      default: return cmp(ver, v) === 0
    }
  })
}
const BUILTIN = new Set(['minecraft', 'java', 'fabricloader', 'fabric', 'quilt_loader', 'quilt_base', 'forge', 'neoforge'])
/** Detecta loader incorrecto, duplicados, conflictos (breaks), dependencias ausentes y versión de Minecraft incompatible. */
export function analyzeContent(id: string): ContentIssue[] {
  const inst = getInstance(id); const dir = gameDir(id); const out: ContentIssue[] = []
  const mods = listContent(id).filter((i) => i.type === 'mod' && i.enabled)
  if (!mods.length) return out
  if (inst.loader === 'vanilla') return [{ level: 'warn', path: '', message: 'Esta instancia es Vanilla: los mods no se cargarán. Crea una con Fabric, Quilt, Forge o NeoForge.' }]
  const compat = inst.loader === 'quilt' ? ['quilt', 'fabric'] : [inst.loader]
  const items = mods.map((i) => ({ i, m: readModMeta(safeJoin(dir, i.path)), n: i.title ?? i.name }))
  const provided = new Set<string>(); const byId = new Map<string, typeof items>()
  for (const x of items) { if (x.m.id) { provided.add(x.m.id); byId.set(x.m.id, [...(byId.get(x.m.id) ?? []), x]) } for (const p of x.m.provides ?? []) provided.add(p) }
  const mc = /^\d+\.\d+(\.\d+)?$/.test(inst.mcVersion) ? nums(inst.mcVersion) : null
  for (const { i, m, n } of items) {
    if (m.platform !== 'unknown' && !compat.includes(m.platform)) out.push({ level: 'error', path: i.path, message: `${n} es un mod de ${m.platform}, pero la instancia usa ${inst.loader}.` })
    for (const b of m.breaks ?? []) if (provided.has(b)) out.push({ level: 'error', path: i.path, message: `${n} es incompatible con «${b}», que también está instalado.` })
    if (m.platform === 'fabric' || m.platform === 'quilt') {
      for (const dep of Object.keys(m.depends ?? {})) {
        if (BUILTIN.has(dep) || provided.has(dep) || (dep.startsWith('fabric-') && provided.has('fabric-api'))) continue
        out.push({ level: 'warn', path: i.path, message: `${n} necesita «${dep}», que no parece estar instalado.` })
      }
      const req = m.depends?.minecraft
      if (mc && req && !(Array.isArray(req) ? req : [req]).some((p) => pred(mc, p))) out.push({ level: 'error', path: i.path, message: `${n} no es compatible con Minecraft ${inst.mcVersion} (requiere ${[req].flat().join(' o ')}).` })
    }
  }
  for (const [mid, xs] of byId) if (xs.length > 1) out.push({ level: 'error', path: xs[1].i.path, message: `Mod duplicado «${mid}»: ${xs.map((x) => x.i.name).join(' y ')}. Elimina uno.` })
  return out
}

// ---------- Perfiles de mods ----------
const pfile = (id: string) => join(instanceDir(id), 'profiles.json')
function readProfiles(id: string): { active?: string; profiles: ModProfile[] } { try { return JSON.parse(readFileSync(pfile(id), 'utf8')) } catch { return { profiles: [] } } }
const pname = (n: string) => { const s = String(n).trim(); if (!s || s.length > 30 || /[\x00-\x1f]/.test(s)) throw new Error('Nombre de perfil inválido (1-30 caracteres)'); return s }
export const listProfiles = readProfiles
export function saveProfile(id: string, name: string): void {
  const n = pname(name); const d = readProfiles(id); const enabled = listContent(id).filter((i) => i.type === 'mod' && i.enabled).map((i) => i.name)
  d.profiles = [...d.profiles.filter((p) => p.name !== n), { name: n, enabled }]; d.active = n; writeFileSync(pfile(id), JSON.stringify(d))
}
/** Un perfil es un conjunto independiente de mods activos: aplicarlo activa/desactiva archivos (sin borrar nada). */
export function applyProfile(id: string, name: string): void {
  const d = readProfiles(id); const p = d.profiles.find((x) => x.name === name); if (!p) throw new Error('El perfil no existe')
  for (const i of listContent(id).filter((x) => x.type === 'mod')) if (i.enabled !== p.enabled.includes(i.name)) toggleContent(id, i.path)
  d.active = name; writeFileSync(pfile(id), JSON.stringify(d))
}
export function deleteProfile(id: string, name: string): void {
  const d = readProfiles(id); d.profiles = d.profiles.filter((p) => p.name !== name); if (d.active === name) d.active = undefined; writeFileSync(pfile(id), JSON.stringify(d))
}
