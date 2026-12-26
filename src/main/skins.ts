import { BrowserWindow, dialog, nativeImage } from 'electron'
import { randomBytes, randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs'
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
/** Los brazos delgados dejan transparente la columna exterior del brazo derecho. */
function detectVariant(buf: Buffer): 'classic' | 'slim' {
  if (buf.readUInt32BE(20) !== 64) return 'classic'
  const px = nativeImage.createFromBuffer(buf).toBitmap()
  return px[(20 * 64 + 54) * 4 + 3] === 0 ? 'slim' : 'classic'
}
function addSkin(buf: Buffer, name: string, variant?: 'classic' | 'slim'): LibSkin {
  checkPng(buf)
  const s: LibSkin = { id: randomUUID(), name: name.trim().slice(0, 40) || 'Skin', variant: variant ?? detectVariant(buf), addedAt: Date.now() }
  mkdirSync(P.skins, { recursive: true }); writeFileSync(join(P.skins, `${s.id}.png`), buf)
  writeIdx([s, ...readIdx()]); return s
}
const fromFile = (path: string): LibSkin => {
  if (!/\.png$/i.test(path) || statSync(path).size > 1_000_000) throw new Error('Skin inválida: debe ser un PNG de menos de 1 MB')
  return addSkin(readFileSync(path), basename(path).replace(/\.png$/i, ''))
}
export async function importSkin(path?: string): Promise<LibSkin | null> {
  if (path) return fromFile(String(path))
  const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow()!, { title: 'Importar skin', filters: [{ name: 'Skin PNG', extensions: ['png'] }], properties: ['openFile'] })
  const file = r.filePaths[0]
  return r.canceled || !file ? null : fromFile(file)
}
const toBuffer = async (url: string) => Buffer.from((await textureData(url)).split(',')[1] ?? '', 'base64')
/** Copia a la colección la skin pública de otro jugador (API oficial de Mojang). */
export async function skinFromPlayer(name: string): Promise<LibSkin> {
  if (!/^\w{1,16}$/.test(name)) throw new Error('Nombre de jugador no válido')
  const u: any = await getJson(`https://api.mojang.com/users/profiles/minecraft/${name}`).catch(() => null)
  if (!/^[0-9a-f]{32}$/i.test(u?.id ?? '')) throw new Error('No se encontró ese jugador')
  const p: any = await getJson(`https://sessionserver.mojang.com/session/minecraft/profile/${u.id}`)
  const raw = p.properties?.find((x: { name: string }) => x.name === 'textures')?.value
  const skin = raw ? JSON.parse(Buffer.from(raw, 'base64').toString('utf8')).textures?.SKIN : null
  if (!skin?.url) throw new Error('Ese jugador usa la skin por defecto')
  return addSkin(await toBuffer(skin.url), String(u.name ?? name), skin.metadata?.model === 'slim' ? 'slim' : 'classic')
}
export async function saveCurrentSkin(): Promise<LibSkin> {
  const p = await getProfile(); const k = p.skins.find((x) => x.state === 'ACTIVE')
  if (!k) throw new Error('Skin no encontrada')
  return addSkin(await toBuffer(k.url), p.name, k.variant === 'SLIM' ? 'slim' : 'classic')
}
export function updateSkin(id: string, patch: { name?: string; variant?: 'classic' | 'slim' }): void {
  assertId(id)
  writeIdx(readIdx().map((s) => s.id !== id ? s : {
    ...s,
    name: typeof patch?.name === 'string' && patch.name.trim() ? patch.name.trim().slice(0, 40) : s.name,
    variant: patch?.variant === 'slim' || patch?.variant === 'classic' ? patch.variant : s.variant
  }))
}
export async function resetSkin(): Promise<void> {
  const s = await getSession()
  const res = await request(`${API}/profile/skins/active`, { method: 'DELETE', headers: { Authorization: `Bearer ${s.accessToken}` } })
  if (!res.ok) throw new Error(`No se pudo aplicar la skin (HTTP ${res.status})`)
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
