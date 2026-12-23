import { createHash } from 'crypto'
import { spawn } from 'child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { Instance, Loader, McVersion } from '@shared/types'
import { download, getJson, request } from './net'
import { P } from './paths'
import { broadcast } from './ipc'
import { securityLog } from './logger'

const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
const cacheFile = () => join(P.config, 'versions-cache.json')
let cache: { at: number; list: any[] } | null = null
/** Catálogo de versiones con caché en disco: la app sigue funcionando sin conexión. */
async function manifest(): Promise<any[]> {
  if (cache && Date.now() - cache.at < 3_600_000) return cache.list
  try {
    const m = await getJson<any>(MANIFEST)
    cache = { at: Date.now(), list: m.versions }
    try { writeFileSync(cacheFile(), JSON.stringify(m.versions)) } catch { /* noop */ }
    return m.versions
  } catch (e) {
    try { const list = JSON.parse(readFileSync(cacheFile(), 'utf8')); cache = { at: Date.now() - 3_000_000, list }; return list } catch { throw e }
  }
}
export async function listVersions(): Promise<McVersion[]> {
  return (await manifest()).map((v) => ({ id: v.id, type: v.type, releaseTime: v.releaseTime }))
}
const metaCache = new Map<string, any>()
const shaFile = () => join(P.config, 'meta-sha.json')
const readShas = (): Record<string, string> => { try { return JSON.parse(readFileSync(shaFile(), 'utf8')) } catch { return {} } }
/**
 * JSON oficial de la versión. Primero la copia local ya verificada (hash registrado) → arranque sin red;
 * si no existe, se descarga y se valida con el SHA-1 del manifiesto oficial.
 */
export async function versionMeta(id: string): Promise<any> {
  if (metaCache.has(id)) return metaCache.get(id)
  const local = join(P.game, 'versions', id, `${id}.json`)
  const known = readShas()[id]
  if (known && existsSync(local)) {
    const text = readFileSync(local, 'utf8')
    if (createHash('sha1').update(text).digest('hex') === known) { const j = JSON.parse(text); metaCache.set(id, j); return j }
  }
  const e = (await manifest()).find((v) => v.id === id)
  if (!e) throw new Error(`Versión de Minecraft desconocida: ${id}`)
  const text = await (await request(e.url)).text()
  if (createHash('sha1').update(text).digest('hex') !== e.sha1) throw new Error('El manifiesto de la versión no pasó la verificación SHA-1')
  mkdirSync(join(P.game, 'versions', id), { recursive: true }); writeFileSync(local, text)
  try { writeFileSync(shaFile(), JSON.stringify({ ...readShas(), [id]: e.sha1 })) } catch { /* noop */ }
  const j = JSON.parse(text); metaCache.set(id, j); return j
}

const META = { fabric: 'https://meta.fabricmc.net/v2/versions/loader', quilt: 'https://meta.quiltmc.org/v3/versions/loader' } as const
const MAVEN = {
  forge: { meta: 'https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml', jar: (mc: string, v: string) => `https://maven.minecraftforge.net/net/minecraftforge/forge/${mc}-${v}/forge-${mc}-${v}-installer.jar` },
  neoforge: { meta: 'https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml', jar: (_mc: string, v: string) => `https://maven.neoforged.net/releases/net/neoforged/neoforge/${v}/neoforge-${v}-installer.jar` }
}
const xml = new Map<string, string[]>()
async function mavenVersions(l: 'forge' | 'neoforge'): Promise<string[]> {
  if (xml.has(l)) return xml.get(l)!
  const res = await request(MAVEN[l].meta)
  if (!res.ok) throw new Error(`No se pudo leer el catálogo de ${l}`)
  const list = [...(await res.text()).matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1])
  xml.set(l, list); return list
}
export async function loaderVersions(loader: Loader, mc: string): Promise<string[]> {
  if (loader === 'vanilla') return []
  if (loader === 'forge') return (await mavenVersions('forge')).filter((v) => v.startsWith(mc + '-')).map((v) => v.slice(mc.length + 1)).reverse()
  if (loader === 'neoforge') {
    const m = mc.match(/^1\.(\d+)(?:\.(\d+))?/)
    const pre = m ? `${m[1]}.${m[2] ?? 0}.` : `${mc}.` // desde 26.x la versión de NeoForge empieza por la de Minecraft
    const all = (await mavenVersions('neoforge')).filter((v) => v.startsWith(pre)).reverse()
    return [...all.filter((v) => !v.includes('-')), ...all.filter((v) => v.includes('-'))]
  }
  const r = await getJson<any[]>(`${META[loader]}/${encodeURIComponent(mc)}`)
  return r.sort((a, b) => Number(b.loader.stable) - Number(a.loader.stable)).map((x) => x.loader.version)
}

function runInstaller(java: string, jar: string): Promise<void> {
  const exe = java.replace(/javaw\.exe$/i, 'java.exe')
  return new Promise((res, rej) => {
    const p = spawn(exe, ['-jar', jar, '--installClient', P.game], { windowsHide: true, cwd: P.tmp })
    let out = ''; const add = (d: Buffer) => { out = (out + d).slice(-3000) }
    p.stdout.on('data', add); p.stderr.on('data', add)
    const t = setTimeout(() => { p.kill(); rej(new Error('El instalador del loader tardó demasiado')) }, 15 * 60_000)
    p.on('error', (e) => { clearTimeout(t); rej(e) })
    p.on('close', (c) => { clearTimeout(t); c === 0 ? res() : rej(new Error(`El instalador del loader falló (código ${c}): ${out.split('\n').slice(-3).join(' ').slice(0, 300)}`)) })
  })
}
/** Forge/NeoForge: descarga el instalador oficial (verificado por SHA-1 del maven) y lo ejecuta en modo cliente. */
async function ensureForgeLike(inst: Instance, java: string): Promise<string> {
  const loader = inst.loader as 'forge' | 'neoforge'
  if (loader === 'forge' && /^1\./.test(inst.mcVersion) && Number(inst.mcVersion.split('.')[1]) < 13) throw new Error('Forge solo está soportado desde Minecraft 1.13')
  const v = inst.loaderVersion ?? (await loaderVersions(loader, inst.mcVersion))[0]
  if (!v) throw new Error(`${loader} no está disponible para Minecraft ${inst.mcVersion}`)
  const id = loader === 'forge' ? `${inst.mcVersion}-forge-${v}` : `neoforge-${v}`
  if (existsSync(join(P.game, 'versions', id, `${id}.json`))) return id
  const url = MAVEN[loader].jar(inst.mcVersion, v)
  const sres = await request(url + '.sha1')
  if (!sres.ok) throw new Error('No se pudo obtener la huella del instalador')
  const sha1 = (await sres.text()).trim().split(/\s+/)[0]
  const jar = join(P.tmp, `${loader}-${v}-installer.jar`)
  broadcast('progress', { id: 'loader', label: `Descargando ${loader}…`, current: 0, total: 1 })
  await download(url, jar, { sha1 })
  const lp = join(P.game, 'launcher_profiles.json')
  if (!existsSync(lp)) { mkdirSync(P.game, { recursive: true }); writeFileSync(lp, JSON.stringify({ profiles: {} })) }
  broadcast('progress', { id: 'loader', label: `Instalando ${loader} (puede tardar unos minutos)…`, current: 0, total: 0 })
  try { await runInstaller(java, jar) } finally { rmSync(jar, { force: true }) }
  if (!existsSync(join(P.game, 'versions', id, `${id}.json`))) throw new Error('La instalación terminó sin generar la versión esperada')
  securityLog('info', 'LOADER_INSTALLED', `${loader} ${v} instalado`)
  return id
}
/** Devuelve el id de versión personalizada que debe usar el launcher (o undefined para vanilla). */
export async function ensureLoaderProfile(inst: Instance, javaPath: string): Promise<string | undefined> {
  if (inst.loader === 'vanilla') return undefined
  if (inst.loader === 'forge' || inst.loader === 'neoforge') return ensureForgeLike(inst, javaPath)
  const lv = inst.loaderVersion ?? (await loaderVersions(inst.loader, inst.mcVersion))[0]
  if (!lv) throw new Error(`${inst.loader} no está disponible para Minecraft ${inst.mcVersion}`)
  const lid = `${inst.loader}-loader-${lv}-${inst.mcVersion}`
  if (existsSync(join(P.game, 'versions', lid, `${lid}.json`))) return lid // ya instalado: sin red
  const prof = await getJson<any>(`${META[inst.loader]}/${encodeURIComponent(inst.mcVersion)}/${encodeURIComponent(lv)}/profile/json`)
  if (!/^[\w.\-+]+$/.test(prof.id)) throw new Error('Perfil de loader inválido')
  const dir = join(P.game, 'versions', prof.id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${prof.id}.json`), JSON.stringify(prof))
  return prof.id
}
