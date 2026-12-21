import { existsSync, readdirSync, renameSync, rmSync } from 'fs'
import { join } from 'path'
import AdmZip from 'adm-zip'
import { getJson, download } from './net'
import { P } from './paths'
import { safeExtract } from './zip'
import { broadcast } from './ipc'

const LTS = [8, 11, 17, 21, 25]
function find(dir: string): string | null {
  if (!existsSync(dir)) return null
  for (const d of readdirSync(dir)) { const p = join(dir, d, 'bin', 'javaw.exe'); if (existsSync(p)) return p }
  return null
}
/** Descarga (una vez) un JRE de Eclipse Temurin, verificando su SHA-256, sin tocar ningún Java del sistema. */
export async function ensureJava(requiredMajor: number): Promise<string> {
  const major = LTS.find((v) => v >= requiredMajor) ?? 21
  const dir = join(P.runtime, 'java', String(major))
  const found = find(dir); if (found) return found
  const prog = (label: string, c = 0, t = 1, done = false) => broadcast('progress', { id: 'java', label, current: c, total: t, done })
  prog(`Preparando Java ${major}…`)
  const assets = await getJson<any[]>(`https://api.adoptium.net/v3/assets/latest/${major}/hotspot?architecture=x64&image_type=jre&os=windows&vendor=eclipse`)
  const pkg = assets[0]?.binary?.package
  if (!pkg?.link || !pkg.checksum) throw new Error(`No hay un JRE ${major} disponible`)
  const zipPath = join(P.tmp, `jre-${major}.zip`)
  await download(pkg.link, zipPath, { sha256: pkg.checksum, onProgress: (d, t) => prog(`Descargando Java ${major}`, d, t || pkg.size) })
  rmSync(dir, { recursive: true, force: true }); rmSync(dir + '.partial', { recursive: true, force: true })
  safeExtract(new AdmZip(zipPath), dir + '.partial'); renameSync(dir + '.partial', dir) // nunca queda un Java a medias
  rmSync(zipPath, { force: true })
  prog('Java listo', 1, 1, true)
  const p = find(dir); if (!p) throw new Error('No se encontró javaw.exe tras instalar Java')
  return p
}
