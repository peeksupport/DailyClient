import { useCallback, useEffect, useRef, useState } from 'react'
import type { ScreenInfo } from '@shared/types'
import { Empty } from '@/components/ui'
import { Icon } from '@/components/Icon'
import { errMsg, invoke } from '@/lib/api'
import { useStore } from '@/lib/store'
import { fmtDate, fmtSize } from '@/lib/format'

function Thumb({ s, onOpen }: { s: ScreenInfo; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null); const [src, setSrc] = useState<string>()
  useEffect(() => {
    const el = ref.current; if (!el) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); invoke('screens:thumb', s.instanceId, s.name).then(setSrc).catch(() => undefined) } }, { rootMargin: '200px' })
    io.observe(el); return () => io.disconnect()
  }, [s.instanceId, s.name])
  return <button ref={ref} className="shot" onClick={onOpen} aria-label={s.name}>{src ? <img src={src} alt="" /> : <div className="shot-ph" />}<span className="shot-meta">{s.instanceName}</span></button>
}

export function Screenshots({ instanceId }: { instanceId?: string } = {}) {
  const s = useStore(); const [inst, setInst] = useState(instanceId ?? ''); const [items, setItems] = useState<ScreenInfo[] | null>(null); const [cur, setCur] = useState<number | null>(null); const [big, setBig] = useState<string>()
  const load = useCallback(() => invoke('screens:list', inst || undefined).then(setItems).catch((e) => s.toast('error', errMsg(e))), [inst])
  useEffect(() => { void load() }, [load, s.game.status])
  const it = cur !== null && items ? items[cur] : null
  useEffect(() => { setBig(undefined); if (it) invoke('screens:full', it.instanceId, it.name).then(setBig).catch((e) => s.toast('error', errMsg(e))) }, [it?.instanceId, it?.name])
  useEffect(() => {
    if (cur === null) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCur(null)
      else if (e.key === 'ArrowRight') setCur((c) => (c !== null && items && c < items.length - 1 ? c + 1 : c))
      else if (e.key === 'ArrowLeft') setCur((c) => (c !== null && c > 0 ? c - 1 : c))
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [cur, items])
  const act = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) s.toast('success', ok) } catch (e) { s.toast('error', errMsg(e)) } }
  return (
    <div className={instanceId ? 'embed' : 'page'}><div className="page-head">{!instanceId && <h1>Capturas</h1>}
      {!instanceId && <select className="select" style={{ width: 220 }} value={inst} onChange={(e) => setInst(e.target.value)}><option value="">Todas las instancias</option>{s.instances.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>}
      <button className="btn ghost sm" onClick={() => void load()}><Icon n="refresh" size={16} />Actualizar</button></div>
      {items && items.length === 0 && <Empty icon="image" title="Aún no hay capturas" text="Pulsa F2 dentro del juego para hacer una captura. Aparecerán aquí." />}
      <div className="shots">{items?.map((x, i) => <Thumb key={x.instanceId + x.name} s={x} onOpen={() => setCur(i)} />)}</div>
      {it && (
        <div className="lightbox" role="dialog" aria-modal="true">
          <div className="lb-bar"><div className="grow"><b>{it.instanceName}</b> <span className="muted">· {fmtDate(it.mtime)} · {fmtSize(it.size)}</span></div>
            <button className="btn ghost sm" onClick={() => void act(() => invoke('screens:copy', it.instanceId, it.name), 'Copiada al portapapeles')}><Icon n="copy" size={16} />Copiar</button>
            <button className="btn ghost sm" onClick={() => void act(() => invoke('screens:save', it.instanceId, it.name))}><Icon n="download" size={16} />Guardar como…</button>
            <button className="btn ghost sm" onClick={() => void act(() => invoke('screens:reveal', it.instanceId, it.name))}><Icon n="folder" size={16} />Mostrar</button>
            <button className="btn danger sm" onClick={() => void act(async () => { await invoke('screens:delete', it.instanceId, it.name); setCur(null); await load() }, 'Enviada a la papelera')}><Icon n="trash" size={16} />Eliminar</button>
            <button className="icon-btn" aria-label="Cerrar" onClick={() => setCur(null)}><Icon n="x" /></button></div>
          <div className="lb-stage" onClick={() => setCur(null)}>{big ? <img src={big} alt="" onClick={(e) => e.stopPropagation()} /> : <div className="muted">Cargando…</div>}</div>
          {cur! > 0 && <button className="lb-nav l" aria-label="Anterior" onClick={() => setCur(cur! - 1)}>‹</button>}
          {cur! < items!.length - 1 && <button className="lb-nav r" aria-label="Siguiente" onClick={() => setCur(cur! + 1)}>›</button>}
        </div>)}
    </div>
  )
}
