import { useEffect, useState } from 'react'
import type { Instance, IntegrityIssue } from '@shared/types'
import { Icon } from '@/components/Icon'
import { Star } from '@/components/Star'
import { IntegrityPrompt, CreateInstance } from '@/components/InstanceDialogs'
import { Modal, ProgressBar } from '@/components/ui'
import { errMsg, invoke, on } from '@/lib/api'
import { CardArt, useArt } from '@/lib/art'
import { useStore } from '@/lib/store'
import { loaderName } from '@/lib/format'
import type { Page } from '@/components/TitleBar'
import type { InstTab } from './InstancePage'

export function Home({ go, openInstance }: { go: (p: Page) => void; openInstance: (id: string, tab?: InstTab) => void }) {
  const s = useStore(); const inst = s.selected
  const [bg, setBg] = useState<string | null>(null); const [issues, setIssues] = useState<IntegrityIssue[] | null>(null)
  const [create, setCreate] = useState(false); const [logs, setLogs] = useState<string[] | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; i: Instance } | null>(null)
  const art = useArt(inst?.mcVersion, 'hero')
  useEffect(() => { setBg(null); if (inst?.hasBackground) invoke('instances:background', inst.id).then(setBg).catch(() => undefined) }, [inst?.id, inst?.hasBackground])
  useEffect(() => { if (!logs) return; return on('game-log', (l) => setLogs((x) => (x ? [...x.slice(-400), l] : x))) }, [!!logs])
  useEffect(() => { if (!menu) return; const c = () => setMenu(null); window.addEventListener('click', c); window.addEventListener('keydown', c); return () => { window.removeEventListener('click', c); window.removeEventListener('keydown', c) } }, [menu])

  async function play(ignore = false, target = inst) {
    if (!target) return setCreate(true)
    if (!s.active) return void s.login()
    try { const r = await invoke('game:launch', target.id, ignore); if (!r.ok) setIssues(r.issues) } catch (e) { s.toast('error', errMsg(e)) }
  }
  const busy = s.game.status !== 'idle'; const mine = s.game.instanceId === inst?.id
  const act = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) s.toast('success', ok) } catch (e) { s.toast('error', errMsg(e)) } }
  const image = bg ?? art
  return (
    <div className="home" style={{ ['--hue' as string]: inst?.hue ?? 205 }}>
      <div className="hero">
      <div key={(inst?.id ?? '') + (image ? 'i' : 'g')} className={`art ${image ? 'img' : 'gen'}`} style={image ? { backgroundImage: `url(${image})` } : undefined} />
      {!inst ? (
        <div className="hero-body"><div className="hero-title">Bienvenido</div><p className="hero-sub">Crea tu primera instancia para empezar a jugar.</p>
          <div className="hero-actions">{!s.active && <button className="btn primary" onClick={() => void s.login()}>Iniciar sesión con Microsoft</button>}<button className={`btn ${s.active ? 'primary' : 'ghost'}`} onClick={() => setCreate(true)}><Icon n="plus" size={18} />Nueva instancia</button></div></div>
      ) : (
        <div className="hero-body" key={inst.id}>
          <Star className="hero-star" />
          <div className="hero-title">{inst.name}</div>
          {s.progress && <ProgressBar p={s.progress} />}
        </div>
      )}
      </div>
      <div className="launchbar">
      <div className="picks">
        {s.instances.slice(0, 6).map((i) => (
          <button key={i.id} className={`pick ${i.id === inst?.id ? 'sel' : ''}`} style={{ ['--hue' as string]: i.hue }} onClick={() => s.select(i.id)} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, i }) }}>
            <CardArt mc={i.mcVersion} /><div className="meta"><div className="name">{i.name}</div><div className="ver">{i.mcVersion} · {loaderName(i.loader)}</div></div>
          </button>
        ))}
        <button className="pick more" aria-label="Todas las versiones" onClick={() => go('versions')}><Icon n="grid" size={22} /></button>
      </div>
      {inst && (
          <div className="hero-actions">
            {busy && mine && s.game.status === 'running'
              ? <button className="btn danger play" onClick={() => void invoke('game:stop')}><Icon n="stop" size={16} />Detener</button>
              : <button className="btn primary play" disabled={busy} onClick={() => void play()}>{!s.active ? 'Iniciar sesión' : s.game.status === 'preparing' && mine ? 'Preparando…' : 'Lanzar'}<small>{inst.mcVersion} · {loaderName(inst.loader)}</small></button>}
            <button className="btn ghost square" aria-label="Ajustes de la instancia" onClick={() => openInstance(inst.id)}><Icon n="sliders" /></button>
            <button className="btn ghost square" aria-label="Consola del juego" onClick={async () => setLogs(await invoke('game:logs'))}><Icon n="term" /></button>
          </div>
      )}
      </div>
      {menu && (
        <div className="ctx" style={{ left: Math.min(menu.x, window.innerWidth - 230), top: Math.min(menu.y, window.innerHeight - 250) }} onClick={(e) => e.stopPropagation()}>
          <button disabled={busy} onClick={() => { s.select(menu.i.id); setMenu(null); void play(false, menu.i) }}><Icon n="play" size={16} />Lanzar</button>
          <button onClick={() => { openInstance(menu.i.id, 'settings'); setMenu(null) }}><Icon n="sliders" size={16} />Ajustes de la instancia</button>
          <button onClick={() => { void invoke('app:openPath', 'instance', menu.i.id); setMenu(null) }}><Icon n="folder" size={16} />Abrir carpeta</button>
          <button onClick={() => { const i = menu.i; setMenu(null); void act(async () => { await invoke('instances:shortcut', i.id) }, 'Acceso directo creado en el escritorio') }}><Icon n="link" size={16} />Crear acceso directo</button>
          <button onClick={() => { const i = menu.i; setMenu(null); void act(() => invoke('instances:duplicate', i.id), 'Instancia duplicada') }}><Icon n="copy" size={16} />Duplicar</button>
        </div>)}
      {create && <CreateInstance onClose={() => setCreate(false)} />}
      {issues && inst && <IntegrityPrompt issues={issues} onClose={() => setIssues(null)} onPlay={() => { setIssues(null); void play(true) }}
        onRepairPlay={async () => { setIssues(null); try { await invoke('instances:repair', inst.id); await play(false) } catch (e) { s.toast('error', errMsg(e)) } }} />}
      {logs && <Modal title="Consola del juego" wide onClose={() => setLogs(null)}><div className="log" data-notr>{logs.length ? logs.join('\n') : 'Aún no hay salida. Lanza el juego para ver el registro.'}</div></Modal>}
    </div>
  )
}
