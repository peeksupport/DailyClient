import { openZip } from './open-zip'
import AdmZip from 'adm-zip'
import { statSync } from 'fs'

export interface ModMeta {
  platform: 'fabric' | 'quilt' | 'forge' | 'neoforge' | 'unknown'
  id?: string; name?: string; version?: string; description?: string; authors?: string[]
  depends?: Record<string, string | string[]>; breaks?: string[]; provides?: string[]; icon?: string
}
const cache = new Map<string, ModMeta>()
const text = (z: AdmZip, n: string): string | null => { const e = z.getEntry(n); return !e || e.header.size > 1_000_000 ? null : e.getData().toString('utf8').replace(/^\uFEFF/, '') }
const img = (z: AdmZip, n?: string): string | undefined => {
  if (!n) return
  const e = z.getEntry(n.replace(/^\/+/, '')); if (!e || e.header.size > 262_144) return
  return 'data:image/png;base64,' + e.getData().toString('base64')
}
const clean = (v?: string) => (v && !v.startsWith('${') ? v : undefined)

/** Lee nombre, versión, autores, icono y dependencias de un mod (Fabric, Quilt, Forge, NeoForge). Solo lectura, con caché. */
export function readModMeta(file: string): ModMeta {
  let key = file; try { key += ':' + statSync(file).mtimeMs } catch { /* noop */ }
  const hit = cache.get(key); if (hit) return hit
  let m: ModMeta = { platform: 'unknown' }
  try {
    const z = openZip(file); const f = text(z, 'fabric.mod.json'); const q = text(z, 'quilt.mod.json')
    if (f) {
      const j = JSON.parse(f); const icon = typeof j.icon === 'string' ? j.icon : j.icon ? (Object.values(j.icon).pop() as string) : undefined
      m = { platform: 'fabric', id: j.id, name: j.name ?? j.id, version: clean(j.version), description: j.description, depends: j.depends, breaks: Object.keys(j.breaks ?? {}), provides: j.provides, icon: img(z, icon),
        authors: (j.authors ?? []).map((a: any) => (typeof a === 'string' ? a : a?.name)).filter(Boolean) }
    } else if (q) {
      const j = JSON.parse(q), l = j.quilt_loader ?? {}, md = l.metadata ?? {}
      m = { platform: 'quilt', id: l.id, name: md.name ?? l.id, version: clean(l.version), description: md.description, authors: Object.keys(md.contributors ?? {}), icon: img(z, typeof md.icon === 'string' ? md.icon : undefined),
        depends: Object.fromEntries((l.depends ?? []).map((d: any) => (typeof d === 'string' ? [d, '*'] : [d.id, d.versions ?? '*']))),
        breaks: (l.breaks ?? []).map((d: any) => (typeof d === 'string' ? d : d.id)), provides: (l.provides ?? []).map((p: any) => (typeof p === 'string' ? p : p.id)) }
    } else {
      const n = ['META-INF/neoforge.mods.toml', 'META-INF/mods.toml'].find((x) => z.getEntry(x))
      if (n) {
        const t = text(z, n) ?? ''; const g = (k: string) => t.match(new RegExp(`^\\s*${k}\\s*=\\s*["']([^"'\\n]+)["']`, 'm'))?.[1]
        m = { platform: n.includes('neoforge') ? 'neoforge' : 'forge', id: g('modId'), name: g('displayName') ?? g('modId'), version: clean(g('version')), authors: g('authors') ? [g('authors')!] : [],
          description: t.match(/description\s*=\s*'''([\s\S]*?)'''/)?.[1]?.trim() ?? g('description'), icon: img(z, g('logoFile')) }
        if (!m.version) m.version = text(z, 'META-INF/MANIFEST.MF')?.match(/Implementation-Version:\s*(\S+)/)?.[1]
      }
    }
  } catch { /* archivo ilegible: se devuelve vacío */ }
  cache.set(key, m); return m
}
export function readPackMeta(file: string): { description?: string; icon?: string } {
  try {
    const z = openZip(file); const t = text(z, 'pack.mcmeta'); let d: unknown
    if (t) { const x = JSON.parse(t).pack?.description; d = typeof x === 'string' ? x : Array.isArray(x) ? x.map((y: any) => y.text ?? y).join('') : x?.text }
    return { description: typeof d === 'string' ? d.replace(/§./g, '') : undefined, icon: img(z, 'pack.png') }
  } catch { return {} }
}
