import { BrowserWindow, clipboard, dialog, nativeImage, shell } from 'electron'
import { copyFileSync, existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import type { ScreenInfo } from '@shared/types'
import { gameDir, safeJoin } from './paths'
import { getInstance, listInstances } from './instances'

const NAME = /^[\w\-. ()]{1,120}\.(png|jpe?g)$/i
const dirOf = (id: string) => join(gameDir(id), 'screenshots')
function pathOf(id: string, name: string): string {
  if (!NAME.test(name)) throw new Error('Nombre de captura inválido')
  const p = safeJoin(dirOf(id), name); if (!existsSync(p)) throw new Error('La captura ya no existe'); return p
}
export function listScreens(id?: string): ScreenInfo[] {
  const out: ScreenInfo[] = []
  for (const inst of id ? [getInstance(id)] : listInstances()) {
    const d = dirOf(inst.id); if (!existsSync(d)) continue
    for (const name of readdirSync(d)) {
      if (!NAME.test(name)) continue
      try { const st = statSync(join(d, name)); out.push({ instanceId: inst.id, instanceName: inst.name, name, mtime: st.mtimeMs, size: st.size }) } catch { /* noop */ }
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime).slice(0, 600)
}
const thumbs = new Map<string, string>()
export function thumb(id: string, name: string): string {
  const p = pathOf(id, name); const key = p + statSync(p).mtimeMs
  const hit = thumbs.get(key); if (hit) return hit
  const img = nativeImage.createFromPath(p); if (img.isEmpty()) throw new Error('Imagen no legible')
  const d = 'data:image/jpeg;base64,' + img.resize({ width: 420, quality: 'good' }).toJPEG(78).toString('base64')
  if (thumbs.size > 400) thumbs.delete(thumbs.keys().next().value as string)
  thumbs.set(key, d); return d
}
export function full(id: string, name: string): string {
  const p = pathOf(id, name); if (statSync(p).size > 40_000_000) throw new Error('Imagen demasiado grande')
  return `data:image/${/png$/i.test(name) ? 'png' : 'jpeg'};base64,` + readFileSync(p).toString('base64')
}
export const copyShot = (id: string, name: string) => clipboard.writeImage(nativeImage.createFromPath(pathOf(id, name)))
export const revealShot = (id: string, name: string) => shell.showItemInFolder(pathOf(id, name))
/** Se envía a la papelera de reciclaje (recuperable), no se borra definitivamente. */
export const trashShot = (id: string, name: string) => shell.trashItem(pathOf(id, name))
export async function saveShot(id: string, name: string): Promise<boolean> {
  const p = pathOf(id, name)
  const r = await dialog.showSaveDialog(BrowserWindow.getFocusedWindow()!, { defaultPath: name, filters: [{ name: 'Imagen', extensions: ['png', 'jpg'] }] })
  if (r.canceled || !r.filePath) return false
  copyFileSync(p, r.filePath); return true
}
