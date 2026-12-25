import { useEffect, useRef } from 'react'
import { SkinViewer, WalkingAnimation } from 'skinview3d'

/** Visor 3D (WebGL) de la skin. Gira con el ratón; la animación respeta el ajuste de animaciones. */
export function Skin3D({ skin, slim, cape, animate }: { skin?: string; slim: boolean; cape?: string | null; animate: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null); const v = useRef<SkinViewer | null>(null)
  useEffect(() => {
    const viewer = new SkinViewer({ canvas: ref.current!, width: 280, height: 380 })
    viewer.controls.enableZoom = false; viewer.fov = 35; v.current = viewer
    return () => { viewer.dispose(); v.current = null }
  }, [])
  useEffect(() => { if (v.current) { v.current.animation = animate ? Object.assign(new WalkingAnimation(), { speed: 0.5 }) : null } }, [animate])
  useEffect(() => { if (skin) void Promise.resolve(v.current?.loadSkin(skin, { model: slim ? 'slim' : 'default' })).catch(() => undefined) }, [skin, slim])
  useEffect(() => { if (cape) void Promise.resolve(v.current?.loadCape(cape)).catch(() => undefined); else v.current?.resetCape() }, [cape])
  return <canvas ref={ref} aria-label="Vista 3D de la skin" style={{ cursor: 'grab' }} />
}
