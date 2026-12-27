import { openZip } from './open-zip'
import AdmZip from 'adm-zip'
import { mkdirSync, writeFileSync } from 'fs'
import { dirname } from 'path'
import type { ProjectType } from '@shared/types'
import { safeJoin } from './paths'
import { securityLog } from './logger'

/** Windows ignora puntos y espacios finales, por eso se quitan antes de mirar la extensión. */
export const isExecutable = (name: string): boolean => /\.(exe|msi|bat|cmd|ps1|vbs|vbe|scr|lnk|com|hta|pif|wsf|reg)$/i.test(name.replace(/[. ]+$/, ''))

/** Extracción segura: sin zip-slip, con límites de entradas y tamaño (anti zip-bomb). */
export function safeExtract(zip: AdmZip, dest: string, opts: { prefix?: string; maxBytes?: number; blockExecutables?: boolean } = {}): void {
  const entries = zip.getEntries()
  if (entries.length > 100_000) throw new Error('Archivo con demasiadas entradas')
  let total = 0; let real = 0
  for (const e of entries) {
    if (e.isDirectory) continue
    let name = e.entryName.replace(/\\/g, '/')
    if (opts.prefix) { if (!name.startsWith(opts.prefix)) continue; name = name.slice(opts.prefix.length) }
    if (!name) continue
    total += e.header.size
    if (total > (opts.maxBytes ?? 4 * 1024 ** 3)) throw new Error('Contenido descomprimido demasiado grande')
    if (opts.blockExecutables && isExecutable(name)) { securityLog('warn', 'IMPORT_BLOCKED', `Ejecutable omitido al importar: ${name.slice(0, 80)}`); continue }
    const out = safeJoin(dest, name)
    mkdirSync(dirname(out), { recursive: true })
    const data = e.getData()
    real += data.length // el tamaño declarado en la cabecera puede mentir
    if (real > (opts.maxBytes ?? 4 * 1024 ** 3)) throw new Error('Contenido descomprimido demasiado grande')
    writeFileSync(out, data)
  }
}

export interface ScanResult { ok: boolean; warnings: string[]; error?: string }
/** Validación estática de mods / resource packs / shaders descargados. */
export function scanArchive(file: string, type: ProjectType): ScanResult {
  let zip: AdmZip
  try { zip = openZip(file) } catch { return { ok: false, warnings: [], error: 'El archivo no es un JAR/ZIP válido' } }
  const entries = zip.getEntries()
  if (entries.length > 60_000) return { ok: false, warnings: [], error: 'Demasiadas entradas en el archivo' }
  const warnings: string[] = []
  const names = new Set<string>()
  let total = 0
  for (const e of entries) {
    const n = e.entryName.replace(/\\/g, '/')
    names.add(n)
    total += e.header.size
    if (n.includes('../') || n.startsWith('/') || /^[a-zA-Z]:/.test(n)) return { ok: false, warnings, error: `Ruta peligrosa dentro del archivo: ${n.slice(0, 80)}` }
    if (/\.(exe|msi|bat|cmd|ps1|vbs|scr|lnk|com)$/i.test(n)) return { ok: false, warnings, error: `Bloqueado: contiene un ejecutable (${n.slice(0, 80)})` }
    if (/\.dll$/i.test(n)) warnings.push(`Contiene una librería nativa: ${n.slice(0, 80)}`)
  }
  if (total > 2 * 1024 ** 3) return { ok: false, warnings, error: 'Contenido descomprimido sospechosamente grande (posible zip-bomb)' }
  if (type === 'mod' && !['fabric.mod.json', 'quilt.mod.json', 'META-INF/mods.toml', 'META-INF/neoforge.mods.toml', 'mcmod.info'].some((m) => names.has(m)))
    warnings.push('No se encontraron metadatos de mod reconocibles')
  return { ok: true, warnings }
}
