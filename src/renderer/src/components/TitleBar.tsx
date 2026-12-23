import { useEffect, useRef, useState } from 'react'
import star from '@/assets/star.png'
import { Icon } from './Icon'
import { invoke } from '@/lib/api'
import { useStore } from '@/lib/store'
import { fmtDate } from '@/lib/format'

export type Page = 'home' | 'versions' | 'search' | 'news' | 'screens' | 'wardrobe' | 'settings' | 'instance'
const NAV: [Page, string][] = [['home', 'Inicio'], ['versions', 'Versiones'], ['search', 'Buscar'], ['news', 'Noticias'], ['screens', 'Capturas'], ['wardrobe', 'Armario']]

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close() }
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open, close])
  return ref
}

export function TitleBar({ page, go, openSettings, openStats }: { page: Page; go: (p: Page) => void; openSettings: (section?: string) => void; openStats: () => void }) {
  const s = useStore(); const [bell, setBell] = useState(false); const [menu, setMenu] = useState(false)
  const bellRef = useOutside(bell, () => setBell(false)); const menuRef = useOutside(menu, () => setMenu(false))
  const set = s.settings; const to = (f: () => void) => () => { setMenu(false); f() }
  const tile = (on: boolean, ic: 'discord' | 'zap', t: string, fn: () => void) => (
    <button className={`tile ${on ? 'on' : ''}`} onClick={fn}><Icon n={ic} size={22} /><div><b>{t}</b><span>{on ? 'Activado' : 'Desactivado'}</span></div></button>)
  return (
    <header className="titlebar">
      <div className="brand"><img src={star} alt="" />DAILYCLIENT</div>
      <nav className="nav" aria-label="Principal">{NAV.map(([k, l]) => <button key={k} className={page === k ? 'on' : ''} onClick={() => go(k)}>{l}</button>)}</nav>
      <div className="tools">
        <button className="icon-btn" title="Cuentas" aria-label="Cuentas" onClick={() => openSettings('accounts')}><Icon n="user" /></button>
        <div className="anchor" ref={bellRef}>
          <button className="icon-btn" title="Actividad" aria-label="Actividad" onClick={() => setBell((b) => !b)}><Icon n="bell" />{s.activity.length > 0 && <span className="dot" />}</button>
          {bell && <div className="popover">{s.activity.length === 0 && <div className="muted" style={{ padding: 12 }}>Sin actividad reciente.</div>}
            {s.activity.map((a) => <div className="pop-item" key={a.id}><span className={`badge ${a.kind === 'error' ? 'crit' : a.kind === 'warn' ? 'warn' : a.kind === 'success' ? 'ok' : ''}`}>{fmtDate(a.ts).split(',').pop()}</span><span style={{ fontSize: 13 }}>{a.text}</span></div>)}</div>}
        </div>
        <div className="anchor" ref={menuRef}>
          <button className="avatar-btn" title={s.active?.name ?? 'Iniciar sesión'} aria-label="Menú de cuenta" onClick={() => setMenu((m) => !m)}>{s.avatar ? <img className="avatar" src={s.avatar} alt={s.active?.name} /> : <div className="avatar" />}</button>
          {menu && set && (
            <div className="menu" role="menu">
              <div className="menu-head">{s.avatar ? <img className="avatar big" src={s.avatar} alt="" /> : <div className="avatar big" />}
                {s.active ? <><div className="grow"><b>{s.active.name}</b><div className="hint">Cuenta de Microsoft</div></div><button className="link" onClick={to(() => openSettings('accounts'))}>Cambiar <Icon n="arrowright" size={14} /></button></>
                  : <button className="btn primary sm" onClick={to(() => void s.login())}>Iniciar sesión con Microsoft</button>}</div>
              <div className="menu-sep" />
              <button className="menu-item" onClick={to(openStats)}><Icon n="chart" size={20} /><span className="grow">Estadísticas</span><Icon n="arrowright" size={16} /></button>
              <button className="menu-item" onClick={to(() => openSettings())}><Icon n="cog" size={20} /><span className="grow">Ajustes</span><Icon n="arrowright" size={16} /></button>
              <div className="menu-label">Ajustes rápidos</div>
              <div className="tiles">{tile(set.discordRpc, 'discord', 'RPC de Discord', () => void s.patchSettings({ discordRpc: !set.discordRpc }))}{tile(set.animations, 'zap', 'Animaciones', () => void s.patchSettings({ animations: !set.animations }))}</div>
              <div className="menu-sep" />
              <div className="menu-foot"><button onClick={to(() => void invoke('app:openPath', 'root'))}><Icon n="folder" size={18} />Abrir carpeta del lanzador</button>
                {s.active && <button onClick={to(() => void invoke('accounts:remove', s.active!.id))}><Icon n="logout" size={18} />Cerrar sesión</button>}</div>
            </div>)}
        </div>
        <span className="sep" />
        <button className="icon-btn" aria-label="Minimizar" onClick={() => void invoke('win:minimize')}><Icon n="min" /></button>
        <button className="icon-btn" aria-label="Maximizar" onClick={() => void invoke('win:toggleMaximize')}><Icon n="max" size={16} /></button>
        <button className="icon-btn close" aria-label="Cerrar" onClick={() => void invoke('win:close')}><Icon n="x" /></button>
      </div>
    </header>
  )
}
