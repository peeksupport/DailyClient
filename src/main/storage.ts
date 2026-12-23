import { readdir, rm, stat } from 'fs/promises'
import { join } from 'path'
import type { StorageInfo } from '@shared/types'
import { P } from './paths'

export async function size(p: string): Promise<number> {
  let n = 0
  try {
    for (const e of await readdir(p, { withFileTypes: true })) {
      const f = join(p, e.name)
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) n += await size(f); else { try { n += (await stat(f)).size } catch { /* noop */ } }
    }
  } catch { /* no existe */ }
  return n
}
const cacheTargets = () => [P.tmp, join(P.config, 'art'), join(P.config, 'news-minecraft-es.json'), join(P.config, 'news-minecraft-en.json'), join(P.config, 'news-daily-es.json'), join(P.config, 'news-daily-en.json'), join(P.config, 'versions-cache.json')]
const sz = async (p: string) => { try { const s = await stat(p); return s.isDirectory() ? size(p) : s.size } catch { return 0 } }
export async function storageInfo(): Promise<StorageInfo> {
  const [instances, game, java, backups] = await Promise.all([size(P.instances), size(P.game), size(P.runtime), size(P.backups)])
  const cache = (await Promise.all(cacheTargets().map(sz))).reduce((a, b) => a + b, 0)
  return { instances, game, java, backups, cache }
}
/** Borra solo cachés regenerables (temporales, imágenes, noticias). Nunca toca instancias, mundos ni copias. */
export async function cleanCache(): Promise<number> {
  const before = (await storageInfo()).cache
  for (const t of cacheTargets()) await rm(t, { recursive: true, force: true }).catch(() => undefined)
  return before
}
