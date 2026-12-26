import { Component, lazy, ReactNode, Suspense, useEffect, useState } from 'react'
import { TitleBar, Page } from './components/TitleBar'
import { ProgressBar, Toasts } from './components/ui'
import { NotesModal } from './components/Notes'
import { StatsModal } from './components/Stats'
import { Icon } from './components/Icon'
import { Welcome } from './pages/Welcome'
import { Home } from './pages/Home'
import { Versions } from './pages/Versions'
import { Search } from './pages/Search'
import { useStore } from './lib/store'
import type { InstTab } from './pages/InstancePage'
import { errMsg, invoke, pathOf } from './lib/api'
import changelog from './assets/CHANGELOG.md?raw'

// Las páginas pesadas se cargan solo al abrirlas: el launcher arranca antes y gasta menos memoria
const News = lazy(() => import('./pages/News').then((m) => ({ default: m.News })))
const Screenshots = lazy(() => import('./pages/Screenshots').then((m) => ({ default: m.Screenshots })))
const Wardrobe = lazy(() => import('./pages/Wardrobe').then((m) => ({ default: m.Wardrobe })))
const InstancePage = lazy(() => import('./pages/InstancePage').then((m) => ({ default: m.InstancePage })))
const SettingsPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.SettingsPage })))

class Boundary extends Component<{ children: ReactNode }, { err?: Error }> {
  state: { err?: Error } = {}
  static getDerivedStateFromError(err: Error) { return { err } }
  render() {
    if (!this.state.err) return this.props.children
    return <div className="page"><div className="empty"><h3>Algo salió mal</h3><p>{this.state.err.message}</p><button className="btn primary" onClick={() => this.setState({ err: undefined })}>Reintentar</button></div></div>
  }
}
const ORDER: Page[] = ['home', 'versions', 'search', 'news', 'screens', 'wardrobe']

export default function App() {
  const s = useStore(); const [page, setPage] = useState<Page>('home'); const [section, setSection] = useState('launcher'); const [instId, setInstId] = useState(''); const [instTab, setInstTab] = useState<InstTab>('summary'); const [stats, setStats] = useState(false); const [drag, setDrag] = useState(false)
  const [notes, setNotes] = useState<{ title: string; text: string } | null>(null)
  const openInstance = (id: string, tab: InstTab = 'summary') => { s.select(id); setInstId(id); setInstTab(tab); setPage('instance') }
  const openSettings = (sec?: string) => { setSection(sec ?? 'launcher'); setPage('settings') }
  // Apariencia: color de acento y modo ligero (también mientras se juega, para gastar menos)
  useEffect(() => { document.documentElement.dataset.accent = s.settings?.accent ?? 'blue' }, [s.settings?.accent])
  useEffect(() => { document.documentElement.dataset.btn = s.settings?.buttonStyle ?? 'rounded' }, [s.settings?.buttonStyle])
  const lite = !!s.settings?.lowResources || s.game.status === 'running'
  // Tras actualizar: muestra las novedades de la versión instalada una sola vez
  useEffect(() => {
    if (!s.info) return
    try {
      const last = localStorage.getItem('dc.ver'); localStorage.setItem('dc.ver', s.info.version)
      if (last && last !== s.info.version) { const sec = changelog.split(/^## /m).find((x) => x.startsWith(s.info!.versionLabel)); if (sec) setNotes({ title: `Novedades de DailyClient ${s.info.versionLabel}`, text: sec.split('\n').slice(1).join('\n') }) }
    } catch { /* noop */ }
  }, [s.info?.version])
  // Atajos: Ctrl+1…6 páginas, Ctrl+, ajustes, Esc cierra los ajustes
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey && /^[1-6]$/.test(e.key)) { setPage(ORDER[+e.key - 1]); e.preventDefault() }
      else if (e.ctrlKey && e.key === ',') { openSettings(); e.preventDefault() }
      else if (e.key === 'Escape' && (page === 'settings' || page === 'instance') && !document.querySelector('.scrim,.lightbox')) setPage('home')
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [page])
  // Arrastrar un .mrpack o .dcinstance a la ventana lo importa
  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setDrag(true) } }
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDrag(false) }
    const drop = async (e: DragEvent) => {
      e.preventDefault(); setDrag(false); const f = e.dataTransfer?.files[0]; if (!f) return
      try { const i = await invoke('instances:importPath', pathOf(f)); if (i) { await s.refreshInstances(); s.select(i.id); s.toast('success', `Instancia importada: ${i.name}`) } } catch (err) { s.toast('error', errMsg(err)) }
    }
    window.addEventListener('dragover', over); window.addEventListener('dragleave', leave); window.addEventListener('drop', drop)
    return () => { window.removeEventListener('dragover', over); window.removeEventListener('dragleave', leave); window.removeEventListener('drop', drop) }
  }, [s.refreshInstances])
  // Primera vez: la bienvenida se muestra antes que cualquier sección
  if (!s.settings) return <div className="app" />
  if (!s.settings.onboarded) return <Welcome />
  return (
    <div className={`app shell ${s.settings?.animations === false ? 'no-anim' : ''} ${lite ? 'lite' : ''}`}>
      <TitleBar page={page} go={setPage} openSettings={openSettings} openStats={() => setStats(true)} />
      <main className="content">
        <Boundary key={page}><Suspense fallback={null}>
          {page === 'home' && <Home go={setPage} openInstance={openInstance} />}
          {page === 'versions' && <Versions go={setPage} openInstance={openInstance} />}
          {page === 'search' && <Search />}
          {page === 'news' && <News />}
          {page === 'screens' && <Screenshots />}
          {page === 'wardrobe' && <Wardrobe />}
          {page === 'instance' && <InstancePage id={instId} tab={instTab} onTab={setInstTab} onBack={() => setPage('home')} />}
          {page === 'settings' && <SettingsPage section={section} onBack={() => setPage('home')} />}
        </Suspense></Boundary>
      </main>
      {s.update?.newer && (
        <div className="update-pill" role="alert"><span>Nueva versión <b>{s.update.version}</b> disponible</span>
          {s.progress?.id === 'update' ? <ProgressBar p={s.progress} /> : <>
            <button className="btn primary sm" disabled={s.game.status !== 'idle'} title={s.game.status !== 'idle' ? 'Cierra Minecraft primero' : undefined} onClick={() => void invoke('updates:install', false).catch((e) => s.toast('error', errMsg(e)))}>{s.info?.portable ? 'Abrir descarga' : 'Instalar y reiniciar'}</button>
            <button className="btn ghost sm" onClick={() => setNotes({ title: `Novedades de ${s.update!.version}`, text: s.update!.notes })}>Novedades</button>
            <button className="icon-btn" aria-label="Descartar" onClick={() => s.setUpdate(null)}><Icon n="x" size={16} /></button></>}
        </div>)}
      {notes && <NotesModal title={notes.title} text={notes.text} onClose={() => setNotes(null)} />}
      {stats && <StatsModal onClose={() => setStats(false)} />}
      {drag && <div className="drop"><Icon n="download" size={40} /><b>Suelta aquí para importar</b><span className="muted">.mrpack o .dcinstance</span></div>}
      <Toasts />
    </div>
  )
}
