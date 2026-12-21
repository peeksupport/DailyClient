import { useEffect, useState } from 'react'
import { invoke } from './api'

const cache = new Map<string, Promise<string | null>>()
/** Imagen oficial de Minecraft para una versión (la entrega el proceso principal, ya redimensionada y en caché de disco). */
export function useArt(mc: string | undefined, size: 'hero' | 'card'): string | null {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    if (!mc) { setSrc(null); return }
    let alive = true; const k = mc + size
    let p = cache.get(k); if (!p) { p = invoke('art:version', mc, size); cache.set(k, p) }
    p.then((v) => { if (!v) cache.delete(k); if (alive) setSrc(v) }).catch(() => cache.delete(k))
    return () => { alive = false }
  }, [mc, size])
  return src
}
export function CardArt({ mc }: { mc: string }) {
  const src = useArt(mc, 'card')
  return <><div className="bg" />{src && <div className="art-bg" style={{ backgroundImage: `url(${src})` }} />}</>
}
