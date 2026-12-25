import AdmZip from 'adm-zip'
import { nativeImage } from 'electron'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { join } from 'path'
import { download } from './net'
import { P } from './paths'
import { log } from './logger'

// Fondos OFICIALES en alta resolución: paquetes de fondos de pantalla de minecraft.net/collectibles
const PACKS = 'https://www.minecraft.net/content/dam/minecraftnet/games/minecraft/software/'
// minecraft.net rechaza clientes sin cabeceras de navegador
const BROWSER = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', Accept: '*/*', 'Accept-Language': 'en-US,en;q=0.9' }
export const GENERIC = 'wallpapers_minecraft_java_edition.zip'
const BY_YEAR: Record<string, string> = { '26.1': 'tiny_takeover_drop', '26.2': 'chaos_cubed_drop', '26.3': 'wilderness_bound_drop', '26.4': 'deep_freeze_drop' }
const BY_MAJOR: Record<number, string> = {
  12: 'wallpapers_minecraft_world_color.zip', 13: 'wallpapers_minecraft_update_aquatic.zip', 14: 'wallpapers_minecraft_village_pillage.zip', 15: 'wallpapers_minecraft_buzzybees.zip',
  16: 'wallpapers_minecraft_nether_update.zip', 17: 'wallpapers_minecraft_caves_cliffs(part1).zip', 18: 'wallpapers_minecraft_caves_cliffs(part2).zip', 19: 'wallpaper_minecraft_wild_update.zip',
  20: 'Minecraft_Trails_and_Tales_.Net.zip', 21: 'wallpapers_tricky_trials_update2.zip'
}
/** Paquete de fondos oficial que corresponde a una versión (la edición Java si no hay uno propio). */
export function wallpaperFor(mc: string): string {
  const m = mc.match(/^(\d+)\.(\d+)(?:\.(\d+))?/); if (!m) return GENERIC
  const [major, minor, patch] = [+m[1], +m[2], +(m[3] ?? 0)]
  if (major >= 26) return BY_YEAR[`${major}.${minor}`] ? `wallpapers_${BY_YEAR[`${major}.${minor}`]}.zip` : GENERIC
  if (major !== 1) return GENERIC
  if (minor === 21) {
    if (patch >= 11) return 'wallpapers_mounts_of_mayhem_drop.zip'
    if (patch >= 9) return 'wallpapers_the_copper_age_drop-1.zip'
    if (patch >= 6) return 'wallpapers_chase_the_skies_update.zip'
    if (patch === 5) return 'wallpapers_spring_to_life_update.zip'
    if (patch === 4) return 'wallpapers_the_garden_awakens_update.zip'
    if (patch >= 2) return 'wallpapers_bundles_of_bravery.zip'
  }
  return BY_MAJOR[minor] ?? GENERIC
}
/** Ancho y alto leyendo solo la cabecera PNG/JPEG. */
function dims(b: Buffer): [number, number] | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)]
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2))
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
  return null
}
/** El render horizontal más adecuado del paquete: cercano a 16:9 y a 2560 px de ancho. */
function best(zip: AdmZip): Buffer | null {
  let pick: Buffer | null = null; let score = Infinity
  for (const e of zip.getEntries()) {
    if (e.isDirectory || /__MACOSX|\/\._/.test(e.entryName) || !/\.(png|jpe?g)$/i.test(e.entryName) || e.header.size > 60_000_000) continue
    const data = e.getData(); const d = dims(data); if (!d) continue
    const [w, h] = d; const ratio = w / h
    if (ratio < 1.5 || ratio > 2.4 || w < 1280) continue
    const s = Math.abs(ratio - 16 / 9) * 10_000 + Math.abs(w - 2560) + (w < 1920 ? 5000 : 0)
    if (s < score) { score = s; pick = data }
  }
  return pick
}
const dir = () => { const d = join(P.config, 'art'); mkdirSync(d, { recursive: true }); return d }
const pending = new Map<string, Promise<string | null>>(); const failed = new Map<string, number>()
async function fetchPack(pack: string, file: string): Promise<string | null> {
  const tmp = join(dir(), pack + '.tmp')
  try {
    await download(PACKS + pack, tmp, { headers: BROWSER, maxBytes: 500 * 1024 ** 2 })
    const data = best(new AdmZip(tmp)); if (!data) throw new Error('sin imágenes horizontales')
    const img = nativeImage.createFromBuffer(data); if (img.isEmpty()) throw new Error('imagen ilegible')
    writeFileSync(file, img.resize({ width: Math.min(2560, img.getSize().width), quality: 'best' }).toJPEG(92))
    log('info', 'art', `Fondo oficial guardado: ${pack}`); return file
  } catch (e) { failed.set(pack, Date.now()); log('warn', 'art', `${pack}: ${(e as Error).message}`); return null }
  finally { rmSync(tmp, { force: true }) }
}
/** Descarga el paquete una sola vez y guarda el render elegido. */
function source(pack: string): Promise<string | null> {
  const file = join(dir(), `wp-${pack.replace(/[^\w-]/g, '_')}.jpg`)
  if (existsSync(file)) return Promise.resolve(file)
  if (Date.now() - (failed.get(pack) ?? 0) < 600_000) return Promise.resolve(null)
  let p = pending.get(pack)
  if (!p) { p = fetchPack(pack, file).finally(() => pending.delete(pack)); pending.set(pack, p) }
  return p
}
export async function versionArt(mc: string, size: 'hero' | 'card'): Promise<string | null> {
  try {
    const pack = wallpaperFor(mc)
    const src = (await source(pack)) ?? (pack === GENERIC ? null : await source(GENERIC))
    if (!src) return null
    if (size === 'hero') return 'data:image/jpeg;base64,' + readFileSync(src).toString('base64')
    const card = src.replace(/\.jpg$/, '-card.jpg')
    if (!existsSync(card)) writeFileSync(card, nativeImage.createFromPath(src).resize({ width: 800, quality: 'best' }).toJPEG(88))
    return 'data:image/jpeg;base64,' + readFileSync(card).toString('base64')
  } catch { return null }
}
