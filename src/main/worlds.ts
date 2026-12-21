import { readFile, readdir, stat } from 'fs/promises'
import { join } from 'path'
import { shell } from 'electron'
import type { DatapackInfo, WorldInfo } from '@shared/types'
import { gameDir, safeJoin } from './paths'
import { size } from './storage'

const saves = (id: string) => join(gameDir(id), 'saves')
function worldPath(id: string, name: string): string {
  if (!name || /[\\/]/.test(name) || name.startsWith('.')) throw new Error('Nombre de mundo inválido')
  return safeJoin(saves(id), name)
}
async function dirs(p: string): Promise<string[]> { try { return (await readdir(p, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.isSymbolicLink()).map((e) => e.name) } catch { return [] } }
export async function listWorlds(id: string): Promise<WorldInfo[]> {
  const out = await Promise.all((await dirs(saves(id))).map(async (name): Promise<WorldInfo> => {
    const p = join(saves(id), name); let icon: string | undefined
    try { const b = await readFile(join(p, 'icon.png')); if (b.length < 300_000) icon = 'data:image/png;base64,' + b.toString('base64') } catch { /* sin icono */ }
    let mtime = 0; try { mtime = (await stat(join(p, 'level.dat'))).mtimeMs } catch { try { mtime = (await stat(p)).mtimeMs } catch { /* noop */ } }
    return { name, size: await size(p), mtime, icon }
  }))
  return out.sort((a, b) => b.mtime - a.mtime)
}
export const openWorld = (id: string, name: string) => shell.openPath(worldPath(id, name)).then(() => undefined)
/** Va a la papelera de reciclaje (recuperable). */
export const trashWorld = (id: string, name: string) => shell.trashItem(worldPath(id, name))
export async function listDatapacks(id: string): Promise<DatapackInfo[]> {
  const out: DatapackInfo[] = []
  for (const world of await dirs(saves(id))) {
    const d = join(saves(id), world, 'datapacks')
    try { for (const e of await readdir(d, { withFileTypes: true })) { if (e.isSymbolicLink()) continue; const p = join(d, e.name); out.push({ world, name: e.name, size: e.isDirectory() ? await size(p) : (await stat(p)).size }) } } catch { /* sin datapacks */ }
  }
  return out
}
