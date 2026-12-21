import { nativeImage } from 'electron'
import { createHash } from 'crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { getJson, request } from './net'
import { P } from './paths'
import { log } from './logger'

const MC = 'https://www.minecraft.net'
// minecraft.net rechaza clientes sin cabeceras de navegador: se envían las habituales
const BROWSER = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', Accept: 'text/html,application/xhtml+xml,image/avif,image/webp,image/*,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' }
const BASE = 'https://launchercontent.mojang.com'
const dir = () => { const d = join(P.config, 'art'); mkdirSync(d, { recursive: true }); return d }

/** Artículos oficiales de minecraft.net que podrían corresponder a una versión (de más a menos específico). */
export function articleSlugs(mc: string): string[] {
  const dash = (s: string) => s.replace(/\./g, '-').toLowerCase()
  const base = mc.replace(/-(pre|rc|snapshot)[-\w.]*$/i, ''); const out: string[] = []
  if (/snapshot|pre|rc|^\d\dw\d\d/i.test(mc)) { out.push(`minecraft-snapshot-${dash(mc)}`); if (/^\d\dw/i.test(mc)) out.push(`minecraft-snapshot-${mc.toLowerCase()}`) }
  out.push(`minecraft-java-edition-${dash(base)}`)
  const branch = base.match(/^(\d+\.\d+)/)?.[1]; if (branch && branch !== base) out.push(`minecraft-java-edition-${dash(branch)}`)
  return [...new Set(out)]
}
/** Imagen de portada (og:image) del artículo oficial: el render/arte oficial en alta resolución. */
async function officialImage(mc: string): Promise<string | null> {
  for (const slug of articleSlugs(mc)) {
    try {
      const r = await request(`${MC}/en-us/article/${slug}`, { headers: BROWSER }); if (!r.ok) { log('debug', 'art', `${slug}: HTTP ${r.status}`); continue }
      const html = await r.text()
      const m = html.match(/<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i) ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i)
      if (m && /^https:\/\/www\.minecraft\.net\/content\/dam\//.test(m[1])) return m[1]
    } catch { /* siguiente candidato */ }
  }
  // Plan B: la API de noticias (la que usan los launchers) trae la imagen de cada artículo
  try {
    const j = await getJson<any>(`${MC}/content/minecraft-net/_jcr_content.articles.grid?tagsPath=minecraft:article/news&offset=0&pageSize=200&lang=/content/minecraft-net/language-masters/en-us`, BROWSER)
    const slugs = articleSlugs(mc)
    for (const s of slugs) { const a = (j.article_grid ?? []).find((x: any) => String(x.article_url ?? '').endsWith('/' + s)); const u = a?.default_tile?.image?.imageURL; if (u) { const full = new URL(u, MC).href; if (/^https:\/\/www\.minecraft\.net\/content\/dam\//.test(full)) return full } }
  } catch (e) { log('debug', 'art', `API de noticias: ${(e as Error).message}`) }
  return null
}
// Respaldo: miniatura 540×540 del índice de notas de versión (solo si no hay artículo con imagen)
let idx: { at: number; entries: any[] } | null = null
async function patchEntries(): Promise<any[]> {
  if (idx && Date.now() - idx.at < 6 * 3600_000) return idx.entries
  const f = join(dir(), 'patchnotes-index.json')
  try { const j = await getJson<any>(`${BASE}/v2/javaPatchNotes.json`); idx = { at: Date.now(), entries: j.entries ?? [] }; try { writeFileSync(f, JSON.stringify(idx.entries)) } catch { /* noop */ } }
  catch (e) { try { idx = { at: Date.now() - 5 * 3600_000, entries: JSON.parse(readFileSync(f, 'utf8')) } } catch { throw e } }
  return idx!.entries
}
async function fallbackImage(mc: string): Promise<string | null> {
  const e = (await patchEntries()).filter((x) => x?.image?.url && /^\/(v2\/)?images\//.test(x.image.url))
  const base = mc.replace(/-(pre|rc|snapshot)[-\w.]*$/i, ''); const branch = mc.match(/^(\d+\.\d+)/)?.[1]
  const hit = e.find((x) => x.version === mc) ?? e.find((x) => x.version === base) ?? (branch ? e.find((x) => x.version === branch) ?? e.find((x) => x.type === 'release' && String(x.version).startsWith(branch + '.')) : undefined) ?? e.find((x) => x.type === 'release')
  return hit ? BASE + hit.image.url : null
}
type Entry = { url: string | null; official: boolean; at: number; v: number }
const mapFile = () => join(dir(), 'map.json')
const readMap = (): Record<string, Entry> => { try { return JSON.parse(readFileSync(mapFile(), 'utf8')) } catch { return {} } }
const fresh = (e?: Entry) => !!e && e.v === 2 && (e.official || Date.now() - e.at < 3600_000)
/** Qué imagen usar para una versión. Lo oficial se recuerda para siempre; los respaldos se reintentan cada 24 h. */
async function sourceFor(mc: string): Promise<Entry> {
  const map = readMap(); const hit = map[mc]
  if (fresh(hit)) return hit!
  let e: Entry
  const off = await officialImage(mc)
  if (off) { e = { url: off, official: true, at: Date.now(), v: 2 }; log('info', 'art', `${mc}: imagen oficial ${off}`) }
  else { let fb: string | null = null; try { fb = await fallbackImage(mc) } catch { /* sin red */ } e = { url: fb, official: false, at: Date.now(), v: 2 }; log('warn', 'art', `${mc}: sin imagen oficial, se usa la miniatura de respaldo`) }
  try { writeFileSync(mapFile(), JSON.stringify({ ...readMap(), [mc]: e })) } catch { /* noop */ }
  return e
}
/** Imagen oficial de la versión como data URL (alta calidad, redimensionada una sola vez y guardada en disco). */
export async function versionArt(mc: string, size: 'hero' | 'card'): Promise<string | null> {
  try {
    const { url } = await sourceFor(mc); if (!url) return null
    const file = join(dir(), `${createHash('sha1').update(url).digest('hex')}-${size}.jpg`)
    if (!existsSync(file)) {
      const res = await request(url, { headers: BROWSER }); if (!res.ok) return null
      const buf = Buffer.from(await res.arrayBuffer()); if (buf.length > 15_000_000) return null
      const img = nativeImage.createFromBuffer(buf); if (img.isEmpty()) return null
      const w = Math.min(size === 'hero' ? 1920 : 560, img.getSize().width) // nunca se amplía: se conserva la nitidez original
      writeFileSync(file, img.resize({ width: w, quality: 'best' }).toJPEG(size === 'hero' ? 90 : 80))
    }
    return 'data:image/jpeg;base64,' + readFileSync(file).toString('base64')
  } catch { return null }
}
