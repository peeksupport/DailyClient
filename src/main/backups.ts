import yazl from 'yazl'
import yauzl from 'yauzl'
import { BrowserWindow, dialog } from 'electron'
import { copyFileSync, createWriteStream, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'fs'
import { basename, join } from 'path'
import { pipeline } from 'stream/promises'
import type { BackupInfo, BackupScope } from '@shared/types'
import { P, assertId, gameDir, instanceDir, safeJoin } from './paths'
import { getInstance } from './instances'
import { hashFile, loadLock, saveLock, sha256File, type Lock } from './integrity'
import { broadcast } from './ipc'
import { log, securityLog } from './logger'
import { getSettings } from './settings'

const dirOf = (id: string) => join(P.backups, assertId(id))
const BID = /^[\w\-]{8,60}$/
const SCOPE: Record<keyof BackupScope, string[]> = { worlds: ['saves'], mods: ['mods'], config: ['config', 'options.txt', 'servers.dat'], resourcepacks: ['resourcepacks', 'shaderpacks'] }
const names = (s: BackupScope) => (Object.keys(SCOPE) as (keyof BackupScope)[]).filter((k) => s[k]).flatMap((k) => SCOPE[k])
const cleanScope = (s: Partial<BackupScope>): BackupScope => ({ worlds: !!s.worlds, mods: !!s.mods, config: !!s.config, resourcepacks: !!s.resourcepacks })

function collect(root: string, top: string[]): { abs: string; rel: string; size: number }[] {
  const out: { abs: string; rel: string; size: number }[] = []
  const walk = (rel: string) => {
    const abs = join(root, rel); let st; try { st = lstatSync(abs) } catch { return }
    if (st.isSymbolicLink()) return // nunca seguir enlaces simbólicos
    if (st.isDirectory()) for (const n of readdirSync(abs)) walk(`${rel}/${n}`)
    else if (st.isFile() && !/(^|\/)session\.lock$/.test(rel)) out.push({ abs, rel, size: st.size })
  }
  for (const t of top) if (existsSync(join(root, t))) walk(t)
  return out
}
const infoFile = (id: string, bid: string) => join(dirOf(id), `${bid}.json`)
const zipFile = (id: string, bid: string) => { if (!BID.test(bid)) throw new Error('Backup inválido'); return join(dirOf(id), `${bid}.dcbackup`) }

export function listBackups(id: string): BackupInfo[] {
  const d = dirOf(id); if (!existsSync(d)) return []
  const out: BackupInfo[] = []
  for (const n of readdirSync(d)) if (n.endsWith('.json')) { try { const i = JSON.parse(readFileSync(join(d, n), 'utf8')) as BackupInfo; if (existsSync(zipFile(id, i.id))) out.push(i) } catch { /* sidecar dañado */ } }
  return out.sort((a, b) => b.createdAt - a.createdAt)
}
function prune(id: string): void {
  const autos = listBackups(id).filter((b) => b.auto)
  for (const b of autos.slice(getSettings().autoBackupKeep)) deleteBackup(id, b.id)
}
/** Copia de seguridad en streaming (soporta mundos de varios GB). Se escribe en .part y solo se publica si termina bien. */
export async function createBackup(id: string, scopeIn: Partial<BackupScope>, label: string, auto = false): Promise<BackupInfo> {
  const inst = getInstance(id); const scope = cleanScope(scopeIn)
  if (!names(scope).length) throw new Error('Elige qué incluir en la copia')
  const files = collect(gameDir(id), names(scope)); const total = files.reduce((s, f) => s + f.size, 0) || 1
  const bid = new Date().toISOString().replace(/[:.]/g, '-') + (auto ? '-a' : '-m')
  mkdirSync(dirOf(id), { recursive: true })
  const dest = zipFile(id, bid), part = dest + '.part'
  const worlds = files.filter((f) => f.rel.startsWith('saves/')).map((f) => f.rel.split('/')[1]).filter((v, i, a) => a.indexOf(v) === i).length
  const { lock } = loadLock(id)
  const zip = new yazl.ZipFile()
  zip.addBuffer(Buffer.from(JSON.stringify({ format: 1, label, createdAt: Date.now(), auto, scope, instance: { name: inst.name, mcVersion: inst.mcVersion, loader: inst.loader, loaderVersion: inst.loaderVersion }, lock })), 'backup.json')
  for (const f of files) zip.addFile(f.abs, 'files/' + f.rel)
  let written = 0, last = 0
  const pid = `backup:${id}`
  try {
    await new Promise<void>((res, rej) => {
      const out = createWriteStream(part)
      zip.on('error', rej); zip.outputStream.on('error', rej).on('data', (c: Buffer) => {
        written += c.length; if (Date.now() - last > 250) { last = Date.now(); broadcast('progress', { id: pid, label: `Creando copia de ${inst.name}…`, current: Math.min(written, total), total }) }
      }).pipe(out); out.on('finish', res).on('error', rej); zip.end()
    })
    renameSync(part, dest)
  } catch (e) { rmSync(part, { force: true }); throw e } finally { broadcast('progress', { id: pid, label: 'Copia terminada', current: 1, total: 1, done: true }) }
  const info: BackupInfo = { id: bid, label: label.slice(0, 60) || 'Copia', createdAt: Date.now(), size: written, sha256: await sha256File(dest), auto, scope, worlds, files: files.length, mcVersion: inst.mcVersion, loader: inst.loader }
  writeFileSync(infoFile(id, bid), JSON.stringify(info))
  if (auto) prune(id)
  securityLog('info', 'BACKUP_CREATED', `Copia de «${inst.name}» (${files.length} archivos)`)
  return info
}
export function deleteBackup(id: string, bid: string): void { rmSync(zipFile(id, bid), { force: true }); rmSync(infoFile(id, bid), { force: true }) }

function readEntry(zipPath: string, wanted: string, max = 2_000_000): Promise<Buffer> {
  return new Promise((res, rej) => yauzl.open(zipPath, { lazyEntries: true, autoClose: true }, (e, zf) => {
    if (e || !zf) return rej(e ?? new Error('ZIP inválido'))
    zf.on('entry', (en) => en.fileName !== wanted ? zf.readEntry() : zf.openReadStream(en, (er, rs) => {
      if (er || !rs) return rej(er); const b: Buffer[] = []; let n = 0
      rs.on('data', (c: Buffer) => { n += c.length; if (n > max) { rs.destroy(); rej(new Error('Entrada demasiado grande')) } else b.push(c) }).on('end', () => res(Buffer.concat(b))).on('error', rej)
    }))
    zf.on('end', () => rej(new Error('Falta backup.json'))).on('error', rej); zf.readEntry()
  }))
}
function extractFiles(zipPath: string, dest: string): Promise<void> {
  return new Promise((res, rej) => yauzl.open(zipPath, { lazyEntries: true, autoClose: true }, (e, zf) => {
    if (e || !zf) return rej(e ?? new Error('ZIP inválido'))
    let count = 0, bytes = 0
    zf.on('entry', (en) => {
      if (!en.fileName.startsWith('files/') || en.fileName.endsWith('/')) return zf.readEntry()
      bytes += en.uncompressedSize
      if (++count > 500_000 || bytes > 200 * 1024 ** 3) return rej(new Error('La copia excede los límites de seguridad'))
      let out: string; try { out = safeJoin(dest, en.fileName.slice(6)) } catch (x) { return rej(x) }
      mkdirSync(join(out, '..'), { recursive: true })
      zf.openReadStream(en, (er, rs) => { if (er || !rs) return rej(er); pipeline(rs, createWriteStream(out)).then(() => zf.readEntry(), rej) })
    })
    zf.on('end', () => res()).on('error', rej); zf.readEntry()
  }))
}
/** Restaura sin riesgo: verifica el hash, extrae a una carpeta temporal, hace una copia de seguridad previa y solo entonces intercambia (con rollback si falla). */
export async function restoreBackup(id: string, bid: string): Promise<void> {
  const info = JSON.parse(readFileSync(infoFile(id, bid), 'utf8')) as BackupInfo; const zp = zipFile(id, bid)
  if ((await sha256File(zp)) !== info.sha256) { securityLog('critical', 'BACKUP_CORRUPT', `La copia ${bid} no coincide con su hash`); throw new Error('La copia está dañada o fue modificada (el hash no coincide). No se restauró nada.') }
  const meta = JSON.parse((await readEntry(zp, 'backup.json')).toString('utf8'))
  if (meta.format !== 1) throw new Error('Formato de copia no compatible')
  const base = instanceDir(id), dir = gameDir(id), tmp = join(base, '.restore-tmp'), old = join(base, '.restore-old')
  rmSync(tmp, { recursive: true, force: true }); rmSync(old, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true })
  try {
    broadcast('progress', { id: `restore:${id}`, label: 'Extrayendo copia…', current: 0, total: 0 })
    await extractFiles(zp, tmp)
    try { await createBackup(id, info.scope, 'Antes de restaurar', true) } catch (e) { log('warn', 'backup', `Sin copia previa: ${(e as Error).message}`) }
    mkdirSync(old, { recursive: true }); const moved: string[] = []
    try {
      for (const n of readdirSync(tmp)) {
        if (existsSync(join(dir, n))) renameSync(join(dir, n), join(old, n))
        renameSync(join(tmp, n), join(dir, n)); moved.push(n)
      }
    } catch (e) {
      for (const n of moved) { rmSync(join(dir, n), { recursive: true, force: true }); if (existsSync(join(old, n))) renameSync(join(old, n), join(dir, n)) }
      throw e
    }
    // Registro de integridad: se conserva lo no tocado y se re-firma solo lo que coincide con su hash
    const restored = new Set(moved); const cur = loadLock(id); const lock: Lock = { files: {} }
    for (const [k, v] of Object.entries(cur.valid ? cur.lock.files : {})) if (!restored.has(k.split('/')[0])) lock.files[k] = v
    for (const [k, v] of Object.entries((meta.lock?.files ?? {}) as Lock['files'])) {
      try { const p = safeJoin(dir, k); if (restored.has(k.split('/')[0]) && existsSync(p) && (await hashFile(p)) === v.sha256) lock.files[k] = v } catch { /* entrada inválida */ }
    }
    saveLock(id, lock); securityLog('info', 'BACKUP_RESTORED', `Copia ${bid} restaurada`)
  } finally { rmSync(tmp, { recursive: true, force: true }); rmSync(old, { recursive: true, force: true }); broadcast('progress', { id: `restore:${id}`, label: 'Restauración terminada', current: 1, total: 1, done: true }) }
}
export async function exportBackup(id: string, bid: string): Promise<string | null> {
  const r = await dialog.showSaveDialog(BrowserWindow.getFocusedWindow()!, { title: 'Exportar copia', defaultPath: `${getInstance(id).name}-${bid}.dcbackup`, filters: [{ name: 'Copia DailyClient', extensions: ['dcbackup'] }] })
  if (r.canceled || !r.filePath) return null
  copyFileSync(zipFile(id, bid), r.filePath); return r.filePath
}
export async function importBackup(id: string): Promise<BackupInfo | null> {
  getInstance(id)
  const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow()!, { title: 'Importar copia', filters: [{ name: 'Copia DailyClient', extensions: ['dcbackup'] }], properties: ['openFile'] })
  if (r.canceled || !r.filePaths[0]) return null
  const meta = JSON.parse((await readEntry(r.filePaths[0], 'backup.json')).toString('utf8'))
  if (meta.format !== 1 || !meta.scope) throw new Error('Archivo de copia no válido')
  const bid = new Date().toISOString().replace(/[:.]/g, '-') + '-i'; mkdirSync(dirOf(id), { recursive: true })
  const dest = zipFile(id, bid); copyFileSync(r.filePaths[0], dest)
  const info: BackupInfo = { id: bid, label: String(meta.label ?? basename(r.filePaths[0])).slice(0, 60) + ' (importada)', createdAt: Date.now(), size: statSync(dest).size, sha256: await sha256File(dest), auto: false,
    scope: cleanScope(meta.scope), worlds: 0, files: 0, mcVersion: String(meta.instance?.mcVersion ?? '?'), loader: meta.instance?.loader ?? 'vanilla' }
  writeFileSync(infoFile(id, bid), JSON.stringify(info)); return info
}
