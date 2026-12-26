import { useCallback, useEffect, useRef, useState } from 'react'
import type { LibSkin, ProfileInfo } from '@shared/types'
import { Empty } from '@/components/ui'
import { Skin3D, type Pose } from '@/components/Skin3D'
import { errMsg, invoke, pathOf } from '@/lib/api'
import { useStore } from '@/lib/store'
import { drawSkin, loadImg } from '@/lib/skin'
import { Icon } from '@/components/Icon'

type Model = 'classic' | 'slim'
const POSES: [Pose, string][] = [['idle', 'Quieto'], ['walk', 'Caminar'], ['run', 'Correr']]

/** Huella de los píxeles: permite saber qué skin de la colección es la que está puesta. */
async function fingerprint(src: string): Promise<string> {
  const img = await loadImg(src); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
  c.getContext('2d')!.drawImage(img, 0, 0); return c.toDataURL()
}
function Mini({ data, slim }: { data?: string; slim: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { if (data) void loadImg(data).then((i) => ref.current && drawSkin(ref.current, i, 5, slim)).catch(() => undefined) }, [data, slim])
  return <canvas ref={ref} width={80} height={160} />
}
function CapeArt({ data }: { data?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (data) void loadImg(data).then((i) => {
      const g = ref.current?.getContext('2d'); if (!g) return
      const k = i.width / 64; g.imageSmoothingEnabled = false; g.clearRect(0, 0, 80, 128); g.drawImage(i, k, k, 10 * k, 16 * k, 0, 0, 80, 128)
    }).catch(() => undefined)
  }, [data])
  return <canvas ref={ref} width={80} height={128} />
}

export function Wardrobe() {
  const s = useStore()
  const [tab, setTab] = useState<'skins' | 'capes'>('skins')
  const [profile, setProfile] = useState<ProfileInfo | null>(null)
  const [lib, setLib] = useState<LibSkin[]>([]); const [data, setData] = useState<Record<string, string>>({})
  const [current, setCurrent] = useState<string>(); const [curSlim, setCurSlim] = useState(false); const [inUse, setInUse] = useState<string>()
  const [capes, setCapes] = useState<Record<string, string>>({})
  const [sel, setSel] = useState<string | null>(null); const [capeSel, setCapeSel] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false); const [query, setQuery] = useState(''); const [player, setPlayer] = useState('')
  const [pose, setPose] = useState<Pose>('walk'); const [spin, setSpin] = useState(false); const [over, setOver] = useState(false)
  const [confirm, setConfirm] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const list = await invoke('skins:library'); setLib(list)
      const pairs = await Promise.all(list.map(async (k) => [k.id, await invoke('skins:data', k.id).catch(() => '')] as const))
      setData(Object.fromEntries(pairs))
      if (!s.active) return setProfile(null)
      const p = await invoke('profile:get'); setProfile(p)
      const got = await Promise.all(p.capes.map(async (c) => [c.id, await invoke('skins:texture', c.url).catch(() => '')] as const))
      setCapes(Object.fromEntries(got))
      const sk = p.skins.find((x) => x.state === 'ACTIVE')
      if (sk) {
        const tex = await invoke('skins:texture', sk.url); setCurrent(tex); setCurSlim(sk.variant === 'SLIM')
        const mine = await fingerprint(tex)
        const prints = await Promise.all(pairs.map(async ([id, d]) => [id, d ? await fingerprint(d) : ''] as const))
        setInUse(prints.find(([, f]) => f === mine)?.[0])
      }
    } catch (e) { s.toast('error', errMsg(e)) }
  }, [s.active?.id])
  useEffect(() => { void reload() }, [reload])

  const act = async (f: () => Promise<unknown>, ok?: string) => {
    setBusy(true)
    try { await f(); if (ok) s.toast('success', ok); await reload() } catch (e) { s.toast('error', errMsg(e)) } finally { setBusy(false) }
  }
  if (!s.active) return <div className="page"><Empty icon="user" title="Inicia sesión para ver tu armario" text="Usamos el inicio de sesión oficial de Microsoft. Nunca te pedimos la contraseña aquí." action={<button className="btn primary" onClick={() => void s.login()}>Iniciar sesión</button>} /></div>

  const skin = lib.find((k) => k.id === sel)
  const activeCape = profile?.capes.find((c) => c.state === 'ACTIVE')?.id ?? null
  const shownCape = capeSel === undefined ? activeCape : capeSel
  const shown = lib.filter((k) => k.name.toLowerCase().includes(query.trim().toLowerCase()))
  const pick = (id: string) => { setSel(id); setConfirm(null) }
  const addPlayer = () => { const n = player.trim(); if (n) void act(async () => { const k = await invoke('skins:fromPlayer', n); setPlayer(''); setSel(k.id) }, `Skin de ${n} añadida`) }

  return (
    <div className="page"
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault(); e.stopPropagation(); setOver(false)
        const files: File[] = Array.from(e.dataTransfer.files)
        if (files.length) void act(async () => { for (const f of files) await invoke('skins:import', pathOf(f)) }, 'Skin importada')
      }}>
      <div className="page-head"><h1>Armario</h1><span className="muted" data-notr>{profile?.name ?? s.active.name}</span></div>
      <div className={`wardrobe ${over ? 'over' : ''}`}>
        <div className="stage">
          <div className="stage-view">
            <span className={`tag ${skin || capeSel !== undefined ? 'warn' : ''}`}>{skin || capeSel !== undefined ? 'Vista previa' : 'En uso'}</span>
            <Skin3D skin={skin ? data[skin.id] : current} slim={skin ? skin.variant === 'slim' : curSlim} cape={shownCape ? capes[shownCape] : null}
              animate={s.settings?.animations !== false} pose={pose} spin={spin} back={tab === 'capes'} />
          </div>
          <div className="stage-tools">
            <div className="seg">{POSES.map(([k, l]) => <button key={k} className={pose === k ? 'on' : ''} onClick={() => setPose(k)}>{l}</button>)}</div>
            <button className={`btn sm ${spin ? 'primary' : 'ghost'}`} aria-pressed={spin} onClick={() => setSpin(!spin)}>Girar</button>
          </div>
          {tab === 'skins' && skin && <div className="stage-edit">
            <input key={skin.id} className="input" aria-label="Nombre de la skin" maxLength={40} defaultValue={skin.name}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
              onBlur={(e) => { const name = e.currentTarget.value.trim(); if (name && name !== skin.name) void act(() => invoke('skins:update', skin.id, { name })) }} />
            <div className="seg">{(['classic', 'slim'] as const).map((m: Model) => <button key={m} className={skin.variant === m ? 'on' : ''} disabled={busy}
              onClick={() => void act(() => invoke('skins:update', skin.id, { variant: m }))}>{m === 'classic' ? 'Clásico' : 'Delgado'}</button>)}</div>
            <button className="btn primary lg" disabled={busy} onClick={() => void act(async () => { await invoke('skins:apply', skin.id, skin.variant); setSel(null) }, 'Skin aplicada')}>Usar esta skin</button>
            <div className="row">
              <button className="btn ghost sm grow" onClick={() => setSel(null)}>Cancelar</button>
              <button className="btn ghost sm" disabled={busy} onClick={() => confirm === skin.id ? void act(async () => { await invoke('skins:delete', skin.id); setSel(null) }, 'Skin eliminada') : setConfirm(skin.id)}>
                <Icon n="trash" size={15} />{confirm === skin.id ? 'Confirmar' : 'Eliminar'}</button>
            </div>
          </div>}
          {tab === 'skins' && !skin && <div className="stage-edit">
            <button className="btn primary" disabled={busy || !current || !!inUse} onClick={() => void act(() => invoke('skins:saveCurrent'), 'Skin guardada')}>{inUse ? 'Ya está en tu colección' : 'Guardar en mi colección'}</button>
            <button className="btn ghost sm" disabled={busy} onClick={() => confirm === 'reset' ? void act(async () => { await invoke('skins:reset'); setConfirm(null) }, 'Skin restablecida') : setConfirm('reset')}>{confirm === 'reset' ? 'Confirmar' : 'Volver a la skin por defecto'}</button>
          </div>}
          {tab === 'capes' && capeSel !== undefined && <div className="stage-edit">
            <button className="btn primary lg" disabled={busy} onClick={() => void act(async () => { await invoke('skins:cape', capeSel); setCapeSel(undefined) }, capeSel ? 'Capa activada' : 'Capa oculta')}>{capeSel ? 'Equipar capa' : 'Quitar capa'}</button>
            <button className="btn ghost sm" onClick={() => setCapeSel(undefined)}>Cancelar</button>
          </div>}
        </div>
        <div className="closet">
          <div className="seg closet-tabs">
            <button className={tab === 'skins' ? 'on' : ''} onClick={() => { setTab('skins'); setCapeSel(undefined) }}>Skins</button>
            <button className={tab === 'capes' ? 'on' : ''} onClick={() => { setTab('capes'); setSel(null) }}>Capas</button>
          </div>
          {tab === 'skins' ? <>
            <div className="closet-bar">
              <button className="btn primary" disabled={busy} onClick={() => void act(async () => { const k = await invoke('skins:import'); if (k) setSel(k.id) })}><Icon n="plus" size={16} />Importar PNG</button>
              <input className="input" aria-label="Nombre de jugador" placeholder="Nombre de un jugador" maxLength={16} value={player} onChange={(e) => setPlayer(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addPlayer() }} />
              <button className="btn ghost" disabled={busy || !player.trim()} onClick={addPlayer}>Copiar su skin</button>
            </div>
            {lib.length > 6 && <input className="input" aria-label="Buscar en mi colección" placeholder="Buscar en mi colección" value={query} onChange={(e) => setQuery(e.target.value)} />}
            {lib.length === 0 ? <div className="closet-empty">Arrastra aquí un PNG de skin, impórtalo o copia la de un jugador.</div> : (
              <div className="skin-grid">{shown.map((k) => (
                <button key={k.id} className={`skin-item ${sel === k.id ? 'on' : ''}`} onClick={() => pick(k.id)}>
                  {inUse === k.id && <span className="tag">En uso</span>}
                  <Mini data={data[k.id]} slim={k.variant === 'slim'} />
                  <span className="skin-name" data-notr>{k.name}</span>
                </button>))}</div>)}
          </> : (
            <div className="skin-grid">
              <button className={`skin-item ${shownCape === null ? 'on' : ''}`} onClick={() => setCapeSel(activeCape === null ? undefined : null)}>
                {activeCape === null && <span className="tag">En uso</span>}<div className="no-cape"><Icon n="x" size={28} /></div><span className="skin-name">Sin capa</span></button>
              {profile?.capes.map((c) => (
                <button key={c.id} className={`skin-item ${shownCape === c.id ? 'on' : ''}`} onClick={() => setCapeSel(c.id === activeCape ? undefined : c.id)}>
                  {activeCape === c.id && <span className="tag">En uso</span>}<CapeArt data={capes[c.id]} /><span className="skin-name" data-notr>{c.alias}</span></button>))}
              {profile && profile.capes.length === 0 && <span className="muted">Tu cuenta no tiene capas.</span>}
            </div>)}
        </div>
      </div>
    </div>
  )
}
