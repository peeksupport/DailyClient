import { useCallback, useEffect, useRef, useState } from 'react'
import type { LibSkin, ProfileInfo } from '@shared/types'
import { Empty } from '@/components/ui'
import { Skin3D } from '@/components/Skin3D'
import { errMsg, invoke } from '@/lib/api'
import { useStore } from '@/lib/store'
import { drawSkin, loadImg } from '@/lib/skin'
import { Icon } from '@/components/Icon'

function Mini({ id, slim }: { id: string; slim: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { invoke('skins:data', id).then(loadImg).then((i) => ref.current && drawSkin(ref.current, i, 4, slim)).catch(() => undefined) }, [id, slim])
  return <canvas ref={ref} />
}
export function Wardrobe() {
  const s = useStore()
  const [profile, setProfile] = useState<ProfileInfo | null>(null); const [lib, setLib] = useState<LibSkin[]>([]); const [variant, setVariant] = useState<'classic' | 'slim'>('classic'); const [busy, setBusy] = useState(false)
  const [current, setCurrent] = useState<string>(); const [curSlim, setCurSlim] = useState(false); const [cape, setCape] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null) // id de skin de la biblioteca en vista previa
  const [previewData, setPreviewData] = useState<string>()
  const reload = useCallback(async () => {
    setLib(await invoke('skins:library'))
    if (!s.active) return setProfile(null)
    try {
      const p = await invoke('profile:get'); setProfile(p)
      const sk = p.skins.find((x) => x.state === 'ACTIVE'); if (sk) { setCurrent(await invoke('skins:texture', sk.url)); setCurSlim(sk.variant === 'SLIM') }
      const c = p.capes.find((x) => x.state === 'ACTIVE'); setCape(c ? await invoke('skins:texture', c.url) : null)
    } catch (e) { s.toast('error', errMsg(e)) }
  }, [s.active?.id])
  useEffect(() => { void reload() }, [reload])
  useEffect(() => { setPreviewData(undefined); if (preview) invoke('skins:data', preview).then(setPreviewData).catch(() => undefined) }, [preview])
  const act = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); s.toast('success', ok); await reload() } catch (e) { s.toast('error', errMsg(e)) } finally { setBusy(false) } }
  if (!s.active) return <div className="page"><Empty icon="user" title="Inicia sesión para ver tu armario" text="Usamos el inicio de sesión oficial de Microsoft. Nunca te pedimos la contraseña aquí." action={<button className="btn primary" onClick={() => void s.login()}>Iniciar sesión</button>} /></div>
  const showing = previewData ?? current
  return (
    <div className="page"><div className="page-head"><h1>Armario</h1><span className="muted">{profile?.name ?? s.active.name}</span></div>
      <div className="wardrobe">
        <div className="panel preview"><Skin3D skin={showing} slim={previewData ? variant === 'slim' : curSlim} cape={cape} animate={s.settings?.animations !== false} />
          <div className="muted">{previewData ? 'Vista previa (sin aplicar)' : 'Skin actual'}</div>
          {previewData && <button className="btn ghost sm" onClick={() => setPreview(null)}>Volver a la actual</button>}</div>
        <div>
          <div className="row" style={{ marginBottom: 16 }}><h3 className="grow">Mis skins</h3>
            <div className="seg">{(['classic', 'slim'] as const).map((v) => <button key={v} className={variant === v ? 'on' : ''} onClick={() => setVariant(v)}>{v === 'classic' ? 'Clásico' : 'Delgado'}</button>)}</div>
            <button className="btn ghost sm" onClick={() => void act(async () => { await invoke('skins:import') }, 'Skin importada')}><Icon n="plus" size={16} />Importar PNG</button></div>
          {lib.length === 0 ? <div className="panel muted">Importa un PNG de 64×64 para guardarlo y aplicarlo cuando quieras.</div> : (
            <div className="skin-grid">{lib.map((k) => (
              <div className={`skin-item ${preview === k.id ? 'on' : ''}`} key={k.id}>
                <button aria-label={`Previsualizar ${k.name}`} onClick={() => setPreview(k.id)}><Mini id={k.id} slim={variant === 'slim'} /></button>
                <div className="muted" style={{ maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.name}</div>
                <div className="row"><button className="btn primary sm" disabled={busy} onClick={() => void act(async () => { await invoke('skins:apply', k.id, variant); setPreview(null) }, 'Skin aplicada')}>Usar</button>
                  <button className="icon-btn" aria-label="Eliminar" style={{ width: 32, height: 32 }} onClick={() => void act(() => invoke('skins:delete', k.id), 'Skin eliminada')}><Icon n="trash" size={16} /></button></div></div>))}</div>)}
          <h3 style={{ margin: '28px 0 12px' }}>Capas</h3>
          <div className="row wrap">
            <button className={`btn sm ${profile?.capes.every((c) => c.state !== 'ACTIVE') ? 'primary' : 'ghost'}`} disabled={busy} onClick={() => void act(() => invoke('skins:cape', null), 'Capa oculta')}>Sin capa</button>
            {profile?.capes.map((c) => <button key={c.id} className={`btn sm ${c.state === 'ACTIVE' ? 'primary' : 'ghost'}`} disabled={busy} onClick={() => void act(() => invoke('skins:cape', c.id), 'Capa activada')}>{c.alias}</button>)}
            {profile && profile.capes.length === 0 && <span className="muted">Tu cuenta no tiene capas.</span>}</div>
        </div></div></div>
  )
}
