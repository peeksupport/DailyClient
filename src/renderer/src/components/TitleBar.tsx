import { useEffect, useRef, useState } from 'react'
import star from '@/assets/star.png'
import { Icon } from './Icon'
import { invoke } from '@/lib/api'
import { useStore } from '@/lib/store'
import { fmtDate } from '@/lib/format'

export type Page = 'home' | 'versions' | 'search' | 'news' | 'screens' | 'wardrobe' | 'settings' | 'instance'
const NAV: [Page, string, string][] = [
  ['home', 'Inicio', 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10'], ['versions', 'Versiones', 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5'],
  ['search', 'Buscar', 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4'], ['news', 'Noticias', 'M4 4h13v16H5a1 1 0 01-1-1zM17 8h3v10a2 2 0 01-2 2M7 8h7M7 12h7M7 16h4'],
  ['screens', 'Capturas', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01'], ['wardrobe', 'Armario', 'M9 4L4 7l2 4 2-1v10h8V10l2 1 2-4-5-3a3 3 0 01-6 0z']]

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
    <>
    <aside className="rail">
      <img className="rail-logo" src={star} alt="DailyClient" />
      <nav className="rail-nav" aria-label="Principal">{NAV.map(([k, l, d]) => <button key={k} className={page === k ? 'on' : ''} aria-current={page === k ? 'page' : undefined} onClick={() => go(k)}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg><span>{l}</span></button>)}</nav>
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
      </div>
    </aside>
    <header className="winbar">
      <span className="winbar-title">DailyClient</span>
        <button className="icon-btn" aria-label="Minimizar" onClick={() => void invoke('win:minimize')}><Icon n="min" /></button>
        <button className="icon-btn" aria-label="Maximizar" onClick={() => void invoke('win:toggleMaximize')}><Icon n="max" size={16} /></button>
        <button className="icon-btn close" aria-label="Cerrar" onClick={() => void invoke('win:close')}><Icon n="x" /></button>
    </header>
    </>
  )
}
