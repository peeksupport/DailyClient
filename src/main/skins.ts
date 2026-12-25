import { BrowserWindow, dialog } from 'electron'
import { randomBytes, randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { basename, join } from 'path'
import type { LibSkin, ProfileInfo } from '@shared/types'
import { P, assertId } from './paths'
import { getSession, setSkin } from './accounts'
import { getJson, request } from './net'

const idx = () => join(P.skins, 'index.json')
const readIdx = (): LibSkin[] => { try { return JSON.parse(readFileSync(idx(), 'utf8')) } catch { return [] } }
const writeIdx = (l: LibSkin[]) => { mkdirSync(P.skins, { recursive: true }); writeFileSync(idx(), JSON.stringify(l)) }
const API = 'https://api.minecraftservices.com/minecraft'
export const listSkins = readIdx

function checkPng(buf: Buffer): void {
  if (buf.length > 1_000_000 || buf.length < 100 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('Skin inválida: debe ser un PNG de menos de 1 MB')
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20)
  if (w !== 64 || (h !== 64 && h !== 32)) throw new Error('Skin inválida: debe medir 64x64 (o 64x32)')
}
export async function importSkin(): Promise<LibSkin | null> {
  const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow()!, { title: 'Importar skin', filters: [{ name: 'Skin PNG', extensions: ['png'] }], properties: ['openFile'] })
  if (r.canceled || !r.filePaths[0]) return null
  const buf = readFileSync(r.filePaths[0]); checkPng(buf)
  const s: LibSkin = { id: randomUUID(), name: basename(r.filePaths[0], '.png').slice(0, 40), variant: 'classic', addedAt: Date.now() }
  mkdirSync(P.skins, { recursive: true }); writeFileSync(join(P.skins, `${s.id}.png`), buf)
  writeIdx([s, ...readIdx()]); return s
}
export function skinData(id: string): string {
  const p = join(P.skins, `${assertId(id)}.png`)
  if (!existsSync(p)) throw new Error('Skin no encontrada')
  return 'data:image/png;base64,' + readFileSync(p).toString('base64')
}
export function deleteSkin(id: string): void { rmSync(join(P.skins, `${assertId(id)}.png`), { force: true }); writeIdx(readIdx().filter((s) => s.id !== id)) }

export async function applySkin(id: string, variant: 'classic' | 'slim'): Promise<void> {
  const s = await getSession()
  const data = readFileSync(join(P.skins, `${assertId(id)}.png`))
  const b = '----dc' + randomBytes(12).toString('hex')
  const body = Buffer.concat([
    Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="variant"\r\n\r\n${variant}\r\n`),
    Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="skin.png"\r\nContent-Type: image/png\r\n\r\n`), data,
    Buffer.from(`\r\n--${b}--\r\n`)
  ])
  const res = await request(`${API}/profile/skins`, { method: 'POST', body, headers: { Authorization: `Bearer ${s.accessToken}`, 'Content-Type': `multipart/form-data; boundary=${b}` } })
  if (!res.ok) throw new Error(`No se pudo aplicar la skin (HTTP ${res.status})`)
}
export async function getProfile(): Promise<ProfileInfo> {
  const s = await getSession()
  const p: any = await getJson(`${API}/profile`, { Authorization: `Bearer ${s.accessToken}` })
  const skins = p.skins ?? []
  setSkin(p.id, skins.find((k: { state: string }) => k.state === 'ACTIVE')?.url) // mantiene al día la cara del perfil
  return { id: p.id, name: p.name, skins, capes: p.capes ?? [] }
}
export async function setCape(capeId: string | null): Promise<void> {
  const s = await getSession()
  const res = await request(`${API}/profile/capes/active`, {
    method: capeId ? 'PUT' : 'DELETE', headers: { Authorization: `Bearer ${s.accessToken}`, 'Content-Type': 'application/json' }, body: capeId ? JSON.stringify({ capeId }) : undefined
  })
  if (!res.ok) throw new Error(`No se pudo cambiar la capa (HTTP ${res.status})`)
}
const texCache = new Map<string, string>()
export async function textureData(url: string): Promise<string> {
  const u = new URL(url)
  // Mojang devuelve las texturas con http://; se descargan siempre por HTTPS
  if (u.hostname === 'textures.minecraft.net' && u.protocol === 'http:') u.protocol = 'https:'
  url = u.href
  if (u.protocol !== 'https:' || u.hostname !== 'textures.minecraft.net') throw new Error('Textura no permitida')
  if (texCache.has(url)) return texCache.get(url)!
  const res = await request(url)
  if (!res.ok) throw new Error('No se pudo descargar la textura')
  const d = 'data:image/png;base64,' + Buffer.from(await res.arrayBuffer()).toString('base64')
  texCache.set(url, d); return d
}
