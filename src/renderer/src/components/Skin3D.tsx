import { useEffect, useRef } from 'react'
import { IdleAnimation, RunningAnimation, SkinViewer, WalkingAnimation } from 'skinview3d'

export type Pose = 'idle' | 'walk' | 'run'

/** Visor 3D (WebGL) de la skin. Se gira con el ratón y la rueda acerca o aleja. */
export function Skin3D({ skin, slim, cape, animate, pose = 'walk', spin = false, back = false }: { skin?: string; slim: boolean; cape?: string | null; animate: boolean; pose?: Pose; spin?: boolean; back?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null); const v = useRef<SkinViewer | null>(null)
  useEffect(() => {
    const viewer = new SkinViewer({ canvas: ref.current!, width: 300, height: 400 })
    viewer.fov = 35; viewer.zoom = 0.9; v.current = viewer
    return () => { viewer.dispose(); v.current = null }
  }, [])
  useEffect(() => {
    if (!v.current) return
    const a = pose === 'run' ? new RunningAnimation() : pose === 'idle' ? new IdleAnimation() : new WalkingAnimation()
    a.speed = pose === 'idle' ? 1 : 0.6
    v.current.animation = animate ? a : null
    v.current.autoRotate = spin
  }, [animate, pose, spin])
  useEffect(() => { if (v.current) v.current.playerObject.rotation.y = back ? Math.PI : 0 }, [back])
  useEffect(() => { if (skin) void Promise.resolve(v.current?.loadSkin(skin, { model: slim ? 'slim' : 'default' })).catch(() => undefined) }, [skin, slim])
  useEffect(() => { if (cape) void Promise.resolve(v.current?.loadCape(cape)).catch(() => undefined); else v.current?.resetCape() }, [cape])
  return <canvas ref={ref} aria-label="Vista 3D de la skin" style={{ cursor: 'grab' }} />
}
