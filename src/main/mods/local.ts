import { BrowserWindow, dialog } from 'electron'
import { copyFileSync, existsSync, mkdirSync, statSync } from 'fs'
import { basename, join } from 'path'
import { gameDir } from '../paths'
import { getInstance } from '../instances'
import { loadLock, saveLock, sha256File } from '../integrity'
import { scanArchive } from '../zip'
import { securityLog } from '../logger'

const KIND = { mod: ['mods', 'jar'], resourcepack: ['resourcepacks', 'zip'], shader: ['shaderpacks', 'zip'] } as const

/** Añade archivos del PC a una instancia. Sin `paths` abre el selector de archivos. */
export async function addFiles(id: string, type: keyof typeof KIND, paths?: string[]): Promise<number> {
  const [folder, ext] = KIND[type]; const inst = getInstance(id)
  if (type === 'mod' && inst.loader === 'vanilla') throw new Error('Esta instancia es Vanilla: los mods necesitan Fabric, Quilt, Forge o NeoForge.')
  if (!paths) {
    const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow()!, { title: 'Añadir archivos', filters: [{ name: ext.toUpperCase(), extensions: [ext] }], properties: ['openFile', 'multiSelections'] })
    if (r.canceled) return 0
    paths = r.filePaths
  }
  const { lock, valid } = loadLock(id)
  if (!valid) throw new Error('El registro de integridad no es válido. Repara la instancia (Ajustes → Verificar integridad) antes de instalar.')
  const dir = join(gameDir(id), folder); mkdirSync(dir, { recursive: true })
  let added = 0; const errors: string[] = []
  for (const src of paths.slice(0, 100)) {
    const name = basename(src).replace(/[^\w.\-+ ()\[\]]/g, '_').slice(-120)
    if (!name.toLowerCase().endsWith('.' + ext) || !existsSync(src) || !statSync(src).isFile()) { errors.push(`${name}: tipo de archivo no permitido`); continue }
    const scan = scanArchive(src, type)
    if (!scan.ok) { securityLog('critical', 'SCAN_BLOCKED', `${name}: ${scan.error}`); errors.push(`${name}: ${scan.error}`); continue }
    const dest = join(dir, name); copyFileSync(src, dest)
    lock.files[`${folder}/${name}`] = { sha256: await sha256File(dest), url: '', name, type }
    added++
  }
  saveLock(id, lock)
  if (errors.length) throw new Error(errors.slice(0, 3).join(' · '))
  return added
}
