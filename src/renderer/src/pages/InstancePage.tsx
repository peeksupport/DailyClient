import { useCallback, useEffect, useMemo, useState } from 'react'
import type { DatapackInfo, Instance, IntegrityIssue, SessionInfo, WorldInfo } from '@shared/types'
import { Icon } from '@/components/Icon'
import { ContentView } from '@/components/ContentManager'
import { BackupManager } from '@/components/BackupManager'
import { IntegrityPrompt } from '@/components/InstanceDialogs'
import { Empty, ProgressBar } from '@/components/ui'
import { Screenshots } from './Screenshots'
import { errMsg, invoke, on } from '@/lib/api'
import { useArt } from '@/lib/art'
import { useStore } from '@/lib/store'
import { fmtDate, fmtSize, fmtTime, loaderName } from '@/lib/format'

export type InstTab = 'summary' | 'logs' | 'shots' | 'mods' | 'shaders' | 'packs' | 'worlds' | 'datapacks' | 'settings'
const TABS: [InstTab, string][] = [['summary', 'Resumen'], ['logs', 'Registros'], ['shots', 'Fotos de pantalla'], ['mods', 'Mods'], ['shaders', 'Sombreadores'], ['packs', 'Texturas'], ['worlds', 'Mundos'], ['datapacks', 'Paquetes de datos'], ['settings', 'Ajustes']]
const DAY = 86400000
const dayNum = (t: number) => { const d = new Date(t); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY) }
const dayLabel = (n: number, lang: string) => new Date(n * DAY).toLocaleDateString(lang, { month: 'short', day: 'numeric', timeZone: 'UTC' })

function Stat({ t, v, sub, wide }: { t: string; v: string; sub?: string; wide?: boolean }) {
  return <div className={`stat-card ${wide ? 'wide' : ''}`}><div className="st">{t}</div><div className="sv">{v}{sub && <span className="ss">{sub}</span>}</div></div>
}
function Summary({ inst }: { inst: Instance }) {
  const s = useStore(); const [ss, setSs] = useState<SessionInfo[] | null>(null); const [range, setRange] = useState<14 | 30 | 90>(14)
  useEffect(() => { invoke('instances:sessions', inst.id).then(setSs).catch(() => setSs([])) }, [inst.id, s.game.status])
  const m = useMemo(() => {
    const list = ss ?? []; const perDay = new Map<number, number>()
    for (const x of list) for (let d = dayNum(x.s); d <= dayNum(x.e); d++) { const a = Math.max(x.s, d * DAY + new Date(d * DAY).getTimezoneOffset() * 60000), b = Math.min(x.e, (d + 1) * DAY + new Date(d * DAY).getTimezoneOffset() * 60000); if (b > a) perDay.set(d, (perDay.get(d) ?? 0) + (b - a)) }
    const days = [...perDay.keys()].sort((a, b) => a - b); let best = 0, run = 0, prev = -9
    for (const d of days) { run = d === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = d }
    const today = dayNum(Date.now()); let cur = 0; for (let d = perDay.has(today) ? today : today - 1; perDay.has(d); d--) cur++
    const total = list.reduce((n, x) => n + (x.e - x.s), 0)
    return { list, perDay, total, avg: list.length ? total / list.length : 0, longest: Math.max(0, ...list.map((x) => x.e - x.s)), cur, best, played: days.length }
  }, [ss])
  const today = dayNum(Date.now()); const bars = Array.from({ length: range }, (_, i) => today - range + 1 + i).map((d) => ({ d, v: m.perDay.get(d) ?? 0 })); const max = Math.max(1, ...bars.map((b) => b.v)); const sum = bars.reduce((n, b) => n + b.v, 0)
  return (
    <div>
      <h2 className="sec-h">Resumen</h2><p className="muted" style={{ marginBottom: 16 }}>Historial de juego de {inst.name}</p>
      {ss && ss.length === 0 && <div className="empty-box">Aún no hay sesiones grabadas para esta instancia. ¡Lánzala y vuelve!</div>}
      <div className="stat-grid">
        <Stat wide t="Tiempo de juego total" v={fmtTime(m.total)} sub={`en ${m.list.length} sesiones`} /><Stat t="Sesiones" v={String(m.list.length)} /><Stat t="Promedio / sesión" v={fmtTime(m.avg)} />
        <Stat t="Sesión más larga" v={fmtTime(m.longest)} /><Stat t="Racha de días" v={`${m.cur}d`} /><Stat t="Mejor racha" v={`${m.best}d`} /><Stat t="Días jugados" v={String(m.played)} />
      </div>
      <div className="panel" style={{ marginTop: 14 }}>
        <div className="row" style={{ marginBottom: 12 }}><div className="grow"><b style={{ fontSize: 18 }}>Tiempo de juego diario</b><div className="hint">{fmtTime(sum)} · {dayLabel(bars[0].d, s.lang)} – {dayLabel(today, s.lang)}</div></div>
          <div className="seg">{([[14, '2S'], [30, '1M'], [90, '3M']] as const).map(([k, l]) => <button key={k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{l}</button>)}</div></div>
        <div className="chart">{bars.map((b) => <div key={b.d} className="bar-col" title={`${dayLabel(b.d, s.lang)}: ${fmtTime(b.v)}`}><i style={{ height: `${Math.max(b.v ? 4 : 1, (b.v / max) * 100)}%`, opacity: b.v ? 1 : 0.25 }} /></div>)}</div>
        <div className="row hint" style={{ justifyContent: 'space-between', marginTop: 6 }}><span>{dayLabel(bars[0].d, s.lang)}</span><span>{dayLabel(today, s.lang)}</span></div>
      </div>
    </div>
  )
}
function Logs({ inst }: { inst: Instance }) {
  const s = useStore(); const [text, setText] = useState('')
  const load = useCallback(() => invoke('instances:log', inst.id).then(setText).catch((e) => s.toast('error', errMsg(e))), [inst.id])
  useEffect(() => { void load() }, [load, s.game.status])
  useEffect(() => on('game-log', (l) => { if (s.game.instanceId === inst.id) setText((x) => x + '\n' + l) }), [inst.id, s.game.instanceId])
  return (<div><div className="row" style={{ marginBottom: 12 }}><h2 className="sec-h grow">Registros</h2>
    <button className="btn ghost sm" onClick={() => void load()}><Icon n="refresh" size={16} />Actualizar</button><button className="btn ghost sm" onClick={() => void invoke('app:openPath', 'instance', inst.id)}><Icon n="folder" size={16} />Abrir carpeta</button></div>
    <div className="log tall" data-notr>{text.trim() || 'Aún no hay registros. Lanza el juego para generar el primero.'}</div></div>)
}
function Worlds({ inst }: { inst: Instance }) {
  const s = useStore(); const [w, setW] = useState<WorldInfo[] | null>(null); const [del, setDel] = useState<string | null>(null)
  const load = useCallback(() => invoke('worlds:list', inst.id).then(setW).catch((e) => { s.toast('error', errMsg(e)); setW([]) }), [inst.id])
  useEffect(() => { void load() }, [load])
  return (<div><h2 className="sec-h">Mundos</h2>{w && w.length === 0 && <Empty icon="folder" title="Aún no hay mundos" text="Crea uno dentro del juego y aparecerá aquí." />}
    {w?.map((x) => (<div className="srow" key={x.name}>{x.icon ? <img className="w-ico" src={x.icon} alt="" /> : <span className="w-ico ph"><Icon n="image" size={20} /></span>}
      <div className="grow"><div className="t">{x.name}</div><div className="d">{fmtSize(x.size)} · {x.mtime ? fmtDate(x.mtime) : '—'}</div></div>
      <div className="ctl"><button className="btn ghost sm" onClick={() => void invoke('worlds:open', inst.id, x.name)}><Icon n="folder" size={14} />Abrir</button>
        {del === x.name ? <><button className="btn ghost sm" onClick={() => setDel(null)}>Cancelar</button><button className="btn danger sm" onClick={async () => { try { await invoke('worlds:trash', inst.id, x.name); s.toast('success', 'Enviado a la papelera'); setDel(null); await load() } catch (e) { s.toast('error', errMsg(e)) } }}>Enviar a la papelera</button></>
          : <button className="icon-btn" aria-label="Eliminar" onClick={() => setDel(x.name)}><Icon n="trash" size={16} /></button>}</div></div>))}</div>)
}
function Datapacks({ inst }: { inst: Instance }) {
  const [d, setD] = useState<DatapackInfo[] | null>(null)
  useEffect(() => { invoke('datapacks:list', inst.id).then(setD).catch(() => setD([])) }, [inst.id])
  return (<div><h2 className="sec-h">Paquetes de datos</h2><p className="muted" style={{ marginBottom: 14 }}>Los paquetes de datos viven dentro de cada mundo.</p>{d && d.length === 0 && <Empty icon="folder" title="Ningún paquete de datos" text="Añade uno en la carpeta datapacks de un mundo." />}
    {d?.map((x) => <div className="srow" key={x.world + x.name}><span className="ic"><Icon n="list" size={20} /></span><div className="grow"><div className="t">{x.name}</div><div className="d">Mundo: {x.world} · {fmtSize(x.size)}</div></div></div>)}</div>)
}
function SettingsTab({ inst, onBack }: { inst: Instance; onBack: () => void }) {
  const s = useStore(); const [ram, setRam] = useState(inst.ramMb); const [issues, setIssues] = useState<IntegrityIssue[] | null>(null); const [del, setDel] = useState(false); const [bk, setBk] = useState(false)
  const max = Math.min(32768, s.info?.totalMemMb ?? 16384)
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) s.toast('success', ok) } catch (e) { s.toast('error', errMsg(e)) } }
  const save = (p: { name?: string; ramMb?: number; jvmArgs?: string; server?: string }) => run(async () => { await invoke('instances:update', inst.id, p); await s.refreshInstances() })
  const row = (ic: Parameters<typeof Icon>[0]['n'], t: string, d: string | undefined, node: React.ReactNode, key: string) => <div className="srow" key={key}><span className="ic"><Icon n={ic} size={22} /></span><div className="grow"><div className="t">{t}</div>{d && <div className="d">{d}</div>}</div><div className="ctl">{node}</div></div>
  return (
    <div><h2 className="sec-h">Ajustes</h2>
      {row('list', 'Nombre', 'Cómo se muestra esta instancia en el launcher.', <input key={inst.name} className="input" style={{ width: 280 }} maxLength={40} defaultValue={inst.name} onBlur={(e) => e.target.value.trim() && e.target.value !== inst.name && void save({ name: e.target.value })} />, 'n')}
      {row('info', 'Versión', 'Para cambiar de versión, crea una instancia nueva o duplica esta.', <span className="badge">{inst.mcVersion} · {loaderName(inst.loader)}{inst.loaderVersion ? ` ${inst.loaderVersion}` : ''}</span>, 'v')}
      {row('monitor', 'Memoria RAM', `Cantidad máxima de memoria para el juego. Recomendado: ${((s.info?.recommendedRamMb ?? 4096) / 1024).toFixed(1)} GB.`, <div className="row" style={{ width: 300 }}><input type="range" min={1024} max={max} step={512} value={Math.min(ram, max)} onChange={(e) => setRam(+e.target.value)} onMouseUp={() => ram !== inst.ramMb && void save({ ramMb: ram })} onKeyUp={() => ram !== inst.ramMb && void save({ ramMb: ram })} /><b style={{ minWidth: 56 }}>{(ram / 1024).toFixed(1)} GB</b></div>, 'r')}
      {row('code', 'Argumentos de la JVM', 'Vacío = usar los globales. Se rechazan -javaagent, -classpath y similares.', <textarea key={inst.jvmArgs} className="textarea" style={{ width: 360 }} defaultValue={inst.jvmArgs} onBlur={(e) => e.target.value !== inst.jvmArgs && void save({ jvmArgs: e.target.value })} />, 'j')}
      {row('link', 'Entrar a un servidor al iniciar', 'Opcional. Formato: play.ejemplo.com:25565', <input key={inst.server} className="input" style={{ width: 280 }} defaultValue={inst.server ?? ''} placeholder="play.ejemplo.com" onBlur={(e) => e.target.value !== (inst.server ?? '') && void save({ server: e.target.value })} />, 's')}
      {row('image', 'Fondo de la instancia', 'Por defecto se usa la imagen oficial de la versión.', <button className="btn ghost sm" onClick={() => void run(async () => { if (await invoke('instances:setBackground', inst.id)) await s.refreshInstances() })}>Cambiar fondo</button>, 'b')}
      {row('link', 'Acceso directo', 'Crea un icono en el escritorio que lanza esta instancia.', <button className="btn ghost sm" onClick={() => void run(async () => { await invoke('instances:shortcut', inst.id) }, 'Acceso directo creado en el escritorio')}>Crear acceso directo</button>, 'a')}
      {row('shield', 'Copias de seguridad', 'Crea, restaura, importa y exporta copias de mundos, mods y configuración.', <button className="btn ghost sm" onClick={() => setBk(true)}>Gestionar copias</button>, 'c')}
      {row('shield', 'Integridad de archivos', 'Comprueba que nada esté dañado o modificado.', <button className="btn ghost sm" onClick={() => void run(async () => setIssues(await invoke('instances:verify', inst.id)))}>Verificar integridad</button>, 'i')}
      {issues && (issues.length === 0 ? <div className="srow"><span className="badge ok">Todo en orden: sin cambios no autorizados</span></div> : <div className="panel" style={{ marginBottom: 10 }}>{issues.map((i) => <div className="sec-row" key={i.path}><span className={`badge ${i.kind === 'unknown' ? '' : 'warn'}`}>{i.kind}</span><span className="grow">{i.path}{i.detail ? ` — ${i.detail}` : ''}</span></div>)}
        <button className="btn primary sm" style={{ marginTop: 12 }} onClick={() => void run(async () => setIssues(await invoke('instances:repair', inst.id)), 'Reparación completada')}><Icon n="refresh" size={16} />Reparar</button></div>)}
      {row('copy', 'Duplicar', 'Crea una copia exacta de la instancia.', <button className="btn ghost sm" onClick={() => void run(async () => { await invoke('instances:duplicate', inst.id) }, 'Instancia duplicada')}>Duplicar</button>, 'd')}
      {row('upload', 'Exportar', 'Genera un archivo .dcinstance para compartir o hacer copia.', <button className="btn ghost sm" onClick={() => void run(async () => { if (await invoke('instances:export', inst.id, false)) s.toast('success', 'Instancia exportada') })}>Exportar</button>, 'e')}
      <div className="sect-label">Zona peligrosa</div>
      {row('trash', 'Eliminar instancia', 'Borra la instancia con sus mundos y mods. No se puede deshacer.', del ? <><button className="btn ghost sm" onClick={() => setDel(false)}>Cancelar</button><button className="btn danger sm" onClick={() => void run(async () => { await invoke('instances:delete', inst.id); await s.refreshInstances(); onBack() })}>Confirmar: eliminar todo</button></> : <button className="btn danger sm" onClick={() => setDel(true)}>Eliminar instancia</button>, 'x')}
      {bk && <BackupManager inst={inst} onClose={() => setBk(false)} />}
    </div>
  )
}

export function InstancePage({ id, tab, onTab, onBack }: { id: string; tab: InstTab; onTab: (t: InstTab) => void; onBack: () => void }) {
  const s = useStore(); const inst = s.instances.find((i) => i.id === id); const art = useArt(inst?.mcVersion, 'hero')
  const [issues, setIssues] = useState<IntegrityIssue[] | null>(null)
  if (!inst) return <div className="page"><Empty icon="alert" title="La instancia ya no existe" action={<button className="btn primary" onClick={onBack}>Volver</button>} /></div>
  const busy = s.game.status !== 'idle'; const mine = s.game.instanceId === inst.id
  async function play(ignore = false) {
    if (!s.active) return void s.login()
    try { const r = await invoke('game:launch', inst!.id, ignore); if (!r.ok) setIssues(r.issues) } catch (e) { s.toast('error', errMsg(e)) }
  }
  return (
    <div className="inst-page" style={{ ['--hue' as string]: inst.hue }}>
      <div className="inst-top">
        {art && <div className="inst-art" style={{ backgroundImage: `url(${art})` }} />}
        <button className="set-back" onClick={onBack}><Icon n="arrowleft" size={16} />De vuelta a Inicio</button>
        <div className="row inst-title"><div className="grow"><h1>{inst.name}</h1><div className="muted">{loaderName(inst.loader)} {inst.mcVersion}</div></div>
          <button className="btn ghost square" aria-label="Abrir carpeta" onClick={() => void invoke('app:openPath', 'instance', inst.id)}><Icon n="folder" /></button>
          <button className="btn ghost square" aria-label="Exportar instancia" onClick={() => void invoke('instances:export', inst.id, false).then((p) => p && s.toast('success', 'Instancia exportada')).catch((e) => s.toast('error', errMsg(e)))}><Icon n="upload" /></button>
          {busy && mine && s.game.status === 'running' ? <button className="btn danger lg" onClick={() => void invoke('game:stop')}><Icon n="stop" size={16} />Detener</button>
            : <button className="btn primary lg" disabled={busy} onClick={() => void play()}>{!s.active ? 'Iniciar sesión' : s.game.status === 'preparing' && mine ? 'Preparando…' : 'Lanzar'}</button>}</div>
        {s.progress && mine && <ProgressBar p={s.progress} />}
        <div className="itabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => onTab(k)}>{l}</button>)}</div>
      </div>
      <div className="inst-body" key={tab + inst.id}>
        {tab === 'summary' && <Summary inst={inst} />}
        {tab === 'logs' && <Logs inst={inst} />}
        {tab === 'shots' && <><h2 className="sec-h">Fotos de pantalla</h2><Screenshots instanceId={inst.id} /></>}
        {tab === 'mods' && <><h2 className="sec-h">Mods</h2><ContentView inst={inst} tab="mod" /></>}
        {tab === 'shaders' && <><h2 className="sec-h">Sombreadores</h2><ContentView inst={inst} tab="shader" /></>}
        {tab === 'packs' && <><h2 className="sec-h">Texturas</h2><ContentView inst={inst} tab="resourcepack" /></>}
        {tab === 'worlds' && <Worlds inst={inst} />}
        {tab === 'datapacks' && <Datapacks inst={inst} />}
        {tab === 'settings' && <SettingsTab inst={inst} onBack={onBack} />}
      </div>
      {issues && <IntegrityPrompt issues={issues} onClose={() => setIssues(null)} onPlay={() => { setIssues(null); void play(true) }} onRepairPlay={async () => { setIssues(null); try { await invoke('instances:repair', inst.id); await play(false) } catch (e) { s.toast('error', errMsg(e)) } }} />}
    </div>
  )
}
