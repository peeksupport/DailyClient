import { openZip } from './open-zip'
import AdmZip from 'adm-zip'
import { BrowserWindow, dialog } from 'electron'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import type { Instance, Loader } from '@shared/types'
import { gameDir, safeJoin } from './paths'
import { createInstance, deleteInstance, getInstance } from './instances'
import { loadLock, saveLock, sha256File, type Lock } from './integrity'
import { download } from './net'
import { isExecutable, safeExtract } from './zip'
import { securityLog } from './logger'
import { broadcast } from './ipc'

const SKIP = new Set(['logs', 'crash-reports', 'saves', '.fabric', 'versions', 'libraries', 'assets'])
const win = () => BrowserWindow.getFocusedWindow() ?? undefined

/** .dcinstance: manifiesto + configuración. Los mods verificados van como URL+SHA-256 (o embebidos si se pide). */
export async function exportInstance(id: string, embedMods: boolean): Promise<string | null> {
  const inst = getInstance(id)
  const r = await dialog.showSaveDialog(win()!, { title: 'Exportar instancia', defaultPath: `${inst.name}.dcinstance`, filters: [{ name: 'Instancia DailyClient', extensions: ['dcinstance'] }] })
  if (r.canceled || !r.filePath) return null
  const { lock } = loadLock(id); const dir = gameDir(id); const zip = new AdmZip()
  const walk = (rel: string) => {
    const abs = join(dir, rel)
    for (const n of readdirSync(abs)) {
      const rp = rel ? `${rel}/${n}` : n
      if (!rel && SKIP.has(n)) continue
      if (statSync(join(dir, rp)).isDirectory()) walk(rp)
      else if (embedMods || !lock.files[rp]?.url) zip.addFile(`files/${rp}`, readFileSync(join(dir, rp)))
    }
  }
  walk('')
  const { id: _i, createdAt, lastPlayed, playtimeMs, ...meta } = inst
  zip.addFile('dailyclient.json', Buffer.from(JSON.stringify({ format: 1, instance: meta, lock })))
  zip.writeZip(r.filePath); return r.filePath
}

const LOADERS = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge']
async function restoreLock(id: string, entries: Lock['files']): Promise<void> {
  const dir = gameDir(id); const lock: Lock = { files: {} }
  for (const [rel, e] of Object.entries(entries)) {
    if (!/^(mods|resourcepacks|shaderpacks)\/[^/]+\.(jar|zip)$/i.test(rel) || !/^[0-9a-f]{64}$/.test(e.sha256)) continue
    const dest = safeJoin(dir, rel)
    if (!existsSync(dest)) await download(e.url, dest, { sha256: e.sha256 }) // host permitido + hash obligatorio
    else if ((await sha256File(dest)) !== e.sha256) throw new Error(`El archivo ${rel} no coincide con su hash`)
    lock.files[rel] = e
  }
  saveLock(id, lock)
}
async function importDc(zip: AdmZip): Promise<Instance> {
  const m = JSON.parse(zip.readAsText('dailyclient.json'))
  if (m.format !== 1 || typeof m.instance?.name !== 'string' || !LOADERS.includes(m.instance.loader)) throw new Error('Archivo .dcinstance no válido')
  const inst = createInstance({ name: m.instance.name, mcVersion: String(m.instance.mcVersion), loader: m.instance.loader as Loader, ramMb: Number(m.instance.ramMb) || undefined }, { hue: Number(m.instance.hue) || 200, loaderVersion: typeof m.instance.loaderVersion === 'string' ? m.instance.loaderVersion : undefined })
  try { safeExtract(zip, gameDir(inst.id), { prefix: 'files/', blockExecutables: true }); await restoreLock(inst.id, m.lock?.files ?? {}) }
  catch (e) { deleteInstance(inst.id); throw e }
  return inst
}
/** .mrpack (Modrinth): descarga cada archivo verificando SHA-512 y aplica overrides. */
async function importMrpack(zip: AdmZip): Promise<Instance> {
  const idx = JSON.parse(zip.readAsText('modrinth.index.json'))
  const d = idx.dependencies ?? {}
  const loader: Loader = d['fabric-loader'] ? 'fabric' : d['quilt-loader'] ? 'quilt' : d.neoforge ? 'neoforge' : d.forge ? 'forge' : 'vanilla'
  const lv = String(d['fabric-loader'] ?? d['quilt-loader'] ?? d.neoforge ?? d.forge ?? '')
  const inst = createInstance({ name: String(idx.name ?? 'Modpack').slice(0, 40), mcVersion: String(d.minecraft), loader }, { loaderVersion: /^[\w.\-+]{1,40}$/.test(lv) ? lv : undefined })
  try {
    const dir = gameDir(inst.id); const lock: Lock = { files: {} }
    for (const f of idx.files ?? []) {
      if (f.env?.client === 'unsupported') continue
      if (isExecutable(String(f.path))) { securityLog('warn', 'IMPORT_BLOCKED', `Ejecutable omitido al importar: ${String(f.path).slice(0, 80)}`); continue }
      if (!f.hashes?.sha512 && !f.hashes?.sha1) throw new Error('El modpack no incluye el hash de un archivo: importación cancelada')
      const dest = safeJoin(dir, String(f.path))
      const { sha256 } = await download(f.downloads[0], dest, { sha512: f.hashes?.sha512, sha1: f.hashes?.sha1 })
      if (/^mods\/[^/]+\.jar$/i.test(f.path)) lock.files[f.path] = { sha256, url: f.downloads[0], name: String(f.path).split('/').pop()!, type: 'mod', provider: 'modrinth' }
    }
    safeExtract(zip, dir, { prefix: 'overrides/', blockExecutables: true }); safeExtract(zip, dir, { prefix: 'client-overrides/', blockExecutables: true })
    saveLock(inst.id, lock)
  } catch (e) { deleteInstance(inst.id); throw e }
  return inst
}
export async function importMrpackFromPath(path: string): Promise<Instance> {
  const inst = await importMrpack(openZip(path))
  securityLog('info', 'INSTANCE_IMPORTED', `Modpack instalado: ${inst.name}`)
  broadcast('instances-changed', null); return inst
}
export async function importInstance(file?: string): Promise<Instance | null> {
  let path = file
  if (!path) {
    const r = await dialog.showOpenDialog(win()!, { title: 'Importar instancia', filters: [{ name: 'Instancia / Modpack', extensions: ['dcinstance', 'mrpack'] }], properties: ['openFile'] })
    if (r.canceled || !r.filePaths[0]) return null
    path = r.filePaths[0]
  }
  if (!/\.(dcinstance|mrpack)$/i.test(path)) throw new Error('Formato no admitido')
  const zip = openZip(path)
  const inst = zip.getEntry('modrinth.index.json') ? await importMrpack(zip) : await importDc(zip)
  securityLog('info', 'INSTANCE_IMPORTED', `Instancia importada: ${inst.name}`)
  broadcast('instances-changed', null); void mkdirSync; return inst
}
