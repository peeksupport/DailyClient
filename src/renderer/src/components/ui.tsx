import { ReactNode, useEffect } from 'react'
import { Icon } from './Icon'
import { useStore } from '@/lib/store'

export function Modal({ title, onClose, children, foot, wide, tabs }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; wide?: boolean; tabs?: ReactNode }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Cerrar"><Icon n="x" /></button></div>
        {tabs}
        <div className="modal-body">{children}</div>
        {foot && <div className="modal-foot">{foot}</div>}
      </div>
    </div>
  )
}
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
}
export function Setting({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return <div className="setting"><div><div className="t">{title}</div>{desc && <div className="d">{desc}</div>}</div>{children}</div>
}
export function Toasts() {
  const { toasts } = useStore()
  return <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}</div>
}
export function Empty({ icon, title, text, action }: { icon: Parameters<typeof Icon>[0]['n']; title: string; text?: string; action?: ReactNode }) {
  return <div className="empty"><Icon n={icon} size={36} /><h3>{title}</h3>{text && <p>{text}</p>}{action}</div>
}
export function ProgressBar({ p }: { p: { label: string; current: number; total: number } }) {
  const pct = p.total ? Math.min(100, (p.current / p.total) * 100) : 0
  return <div className="launch-progress"><div className="bar"><i style={{ width: `${pct}%` }} /></div><div className="bar-label">{p.label}{p.total ? ` · ${Math.round(pct)}%` : ''}</div></div>
}
