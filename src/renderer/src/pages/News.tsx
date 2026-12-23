import { useCallback, useEffect, useState } from 'react'
import type { NewsItem } from '@shared/types'
import { Empty } from '@/components/ui'
import { Icon } from '@/components/Icon'
import { errMsg, invoke } from '@/lib/api'
import { useStore } from '@/lib/store'

export function News() {
  const s = useStore(); const [src, setSrc] = useState<'minecraft' | 'daily'>('minecraft'); const [items, setItems] = useState<NewsItem[] | null>(null); const [err, setErr] = useState('')
  const load = useCallback(() => { setItems(null); setErr(''); invoke('news:get', src, s.lang).then(setItems).catch((e) => { setErr(errMsg(e)); setItems([]) }) }, [src, s.lang])
  useEffect(load, [load])
  const open = (u: string) => void invoke('app:openExternal', u).catch((e) => s.toast('error', errMsg(e)))
  return (
    <div className="page"><div className="page-head"><h1>Noticias</h1>
      <div className="seg"><button className={src === 'minecraft' ? 'on' : ''} onClick={() => setSrc('minecraft')}>Minecraft</button><button className={src === 'daily' ? 'on' : ''} onClick={() => setSrc('daily')}>DailyClient</button></div>
      <button className="btn ghost sm" onClick={load}><Icon n="refresh" size={16} />Actualizar</button></div>
      {items === null && <div className="muted">Cargando noticias…</div>}
      {items && items.length === 0 && <Empty icon="alert" title={err ? 'No se pudieron cargar las noticias' : 'Sin noticias por ahora'} text={err || (src === 'daily' ? 'Aún no hay versiones publicadas.' : undefined)} action={<button className="btn primary" onClick={load}>Reintentar</button>} />}
      <div className="news-grid">{items?.map((n) => (
        <button key={n.id} className="news-card" onClick={() => open(n.url)}>
          {n.image ? <img src={n.image} alt="" loading="lazy" /> : <div className="news-ph"><Icon n="image" size={28} /></div>}
          <div className="news-body"><div className="row"><span className="badge">{n.category}</span><span className="hint">{n.date ? new Date(n.date).toLocaleDateString(s.lang, { dateStyle: 'medium' }) : ''}</span></div>
            <h3>{n.title}</h3>{n.summary && <p className="clamp2">{n.summary}</p>}</div>
        </button>))}</div>
    </div>
  )
}
