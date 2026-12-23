import { Modal, Empty } from './ui'
import { useStore } from '@/lib/store'
import { fmtDate, fmtTime, loaderName } from '@/lib/format'

export function StatsModal({ onClose }: { onClose: () => void }) {
  const s = useStore(); const list = [...s.instances].sort((a, b) => b.playtimeMs - a.playtimeMs); const total = list.reduce((n, i) => n + i.playtimeMs, 0); const max = list[0]?.playtimeMs || 1
  return (
    <Modal title="Estadísticas" onClose={onClose}>
      <div className="stats"><div className="panel"><div className="hint">Tiempo total jugado</div><div className="big">{fmtTime(total)}</div></div><div className="panel"><div className="hint">Instancias</div><div className="big">{list.length}</div></div></div>
      {list.length === 0 && <Empty icon="chart" title="Aún no hay datos" text="Juega con alguna instancia y verás aquí tus estadísticas." />}
      {list.map((i) => (
        <div className="stat-row" key={i.id}><div className="row"><b className="grow">{i.name}</b><span className="muted">{fmtTime(i.playtimeMs)}</span></div>
          <div className="bar"><i style={{ width: `${(i.playtimeMs / max) * 100}%` }} /></div>
          <div className="hint">{i.mcVersion} · {loaderName(i.loader)}{i.lastPlayed ? ` · Última vez: ${fmtDate(i.lastPlayed)}` : ''}</div></div>))}
    </Modal>
  )
}
