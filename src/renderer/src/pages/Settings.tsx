import { ReactNode, useEffect, useMemo, useState } from 'react'
import type { LogEntry, SecurityEvent, Settings, StorageInfo, UpdateInfo } from '@shared/types'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import { Icon } from '@/components/Icon'
import { ProgressBar, Switch } from '@/components/ui'
import { pickLang } from '@/components/Notes'
import { errMsg, invoke } from '@/lib/api'
import { useStore } from '@/lib/store'
import { fmtDate, fmtSize } from '@/lib/format'
import changelog from '@/assets/CHANGELOG.md?raw'

type IconName = Parameters<typeof Icon>[0]['n']
const SECTIONS: { group: string; items: [string, IconName, string][] }[] = [
  { group: 'Ajustes del lanzador', items: [['launcher', 'rocket', 'Ajustes de lanzador'], ['java', 'code', 'Java y rendimiento'], ['storage', 'db', 'Almacenamiento'], ['appearance', 'brush', 'Apariencia'], ['apis', 'key', 'APIs'], ['language', 'globe', 'Idioma']] },
  { group: 'Ajustes de juego', items: [['minecraft', 'sliders', 'Ajustes de Minecraft'], ['accounts', 'user', 'Cuentas'], ['backups', 'shield', 'Copias de seguridad']] },
  { group: 'Sobre', items: [['security', 'shield', 'Seguridad'], ['logs', 'term', 'Registros'], ['updates', 'refresh', 'Actualizaciones'], ['changelog', 'list', 'Registro de cambios']] }
]
const ACCENTS: [Settings['accent'], string][] = [['blue', '#1d8fe8'], ['violet', '#8b5cf6'], ['green', '#3fb97c'], ['orange', '#f08a24'], ['pink', '#ec5fa8'], ['red', '#e5534b']]
interface Row { sec: string; ic: IconName; t: string; d?: string; keys?: (keyof Settings)[]; node: ReactNode }

function Sel<T extends string>({ value, opts, onChange, w = 190 }: { value: T; opts: [T, string][]; onChange: (v: T) => void; w?: number }) {
  return <select className="select" style={{ width: w }} value={value} onChange={(e) => onChange(e.target.value as T)}>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
}

export function SettingsPage({ section, onBack }: { section: string; onBack: () => void }) {
  const s = useStore(); const set = s.settings; const info = s.info
  const [sec, setSec] = useState(section); const [q, setQ] = useState('')
  const [storage, setStorage] = useState<StorageInfo | null>(null); const [slog, setSlog] = useState<SecurityEvent[]>([]); const [alog, setAlog] = useState<LogEntry[]>([]); const [lv, setLv] = useState<LogEntry['level']>('info')
  const [upd, setUpd] = useState<UpdateInfo | null | undefined>(undefined); const [checking, setChecking] = useState(false)
  useEffect(() => setSec(section), [section])
  useEffect(() => { if (sec === 'storage') invoke('storage:info').then(setStorage).catch(() => undefined); if (sec === 'security') invoke('security:log').then(setSlog).catch(() => undefined) }, [sec])
  useEffect(() => { if (sec === 'logs') invoke('logs:app', lv).then(setAlog).catch(() => undefined) }, [sec, lv])
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) s.toast('success', ok) } catch (e) { s.toast('error', errMsg(e)) } }
  const def = useMemo(() => ({ ...DEFAULT_SETTINGS, defaultRamMb: info?.recommendedRamMb ?? 4096 }) as Settings, [info?.recommendedRamMb])
  if (!set || !info) return null
  const p = s.patchSettings; const maxRam = Math.min(32768, info.totalMemMb)
  const sw = (k: 'discordRpc' | 'startMaximized' | 'telemetry' | 'lowResources' | 'animations' | 'showSnapshots' | 'autoRepair' | 'checkIntegrityOnLaunch' | 'autoBackupWorlds', l: string) => <Switch label={l} on={set[k]} onChange={(v) => void p({ [k]: v })} />
  const txt = (k: 'javaPath' | 'msClientId' | 'discordClientId' | 'curseforgeKey', ph: string, pw = false) => <input key={String(set[k])} className="input" style={{ width: 300 }} type={pw ? 'password' : 'text'} defaultValue={set[k]} placeholder={ph} onBlur={(e) => e.target.value !== set[k] && void p({ [k]: e.target.value.trim() })} />

  const rows: Row[] = [
    { sec: 'launcher', ic: 'discord', t: 'Discord RPC', d: 'Muestra a qué juegas en tu perfil de Discord.', keys: ['discordRpc'], node: sw('discordRpc', 'Discord RPC') },
    { sec: 'launcher', ic: 'max', t: 'Iniciar maximizado', d: 'Abre la ventana del launcher maximizada. Se aplica al reiniciar.', keys: ['startMaximized'], node: sw('startMaximized', 'Iniciar maximizado') },
    { sec: 'launcher', ic: 'eye', t: 'Mientras se juega', d: 'Lo que hace el launcher mientras Minecraft está en ejecución.', keys: ['closeOnLaunch'], node: <Sel value={set.closeOnLaunch} onChange={(v) => void p({ closeOnLaunch: v })} opts={[['keep', 'Mantener abierto'], ['minimize', 'Minimizar'], ['hide', 'Ocultar en la bandeja']]} /> },
    { sec: 'launcher', ic: 'power', t: 'Al cerrar la ventana', d: 'Salir del todo o seguir en segundo plano (bandeja del sistema).', keys: ['closeAction'], node: <Sel value={set.closeAction} onChange={(v) => void p({ closeAction: v })} opts={[['exit', 'Salir'], ['tray', 'Seguir en segundo plano']]} /> },
    { sec: 'launcher', ic: 'chart', t: 'Telemetría anónima', d: 'Desactivada. Por ahora DailyClient no envía ningún dato.', keys: ['telemetry'], node: sw('telemetry', 'Telemetría') },
    { sec: 'java', ic: 'monitor', t: 'Memoria RAM por defecto', d: `Para instancias nuevas. Recomendado para tu equipo: ${(def.defaultRamMb / 1024).toFixed(1)} GB.`, keys: ['defaultRamMb'], node: <div className="row" style={{ width: 300 }}><input type="range" min={1024} max={maxRam} step={512} value={Math.min(set.defaultRamMb, maxRam)} onChange={(e) => void p({ defaultRamMb: +e.target.value })} /><b style={{ minWidth: 56 }}>{(set.defaultRamMb / 1024).toFixed(1)} GB</b></div> },
    { sec: 'java', ic: 'code', t: 'Ruta de Java', d: 'Vacío = descarga automática y verificada de Java.', keys: ['javaPath'], node: txt('javaPath', 'C:\\...\\bin\\javaw.exe') },
    { sec: 'java', ic: 'zap', t: 'Prioridad del juego', d: 'Más prioridad = más fluidez, a costa de otros programas.', keys: ['gamePriority'], node: <Sel value={set.gamePriority} onChange={(v) => void p({ gamePriority: v })} opts={[['normal', 'Normal'], ['above', 'Superior (recomendado)'], ['high', 'Alta']]} /> },
    { sec: 'java', ic: 'zap', t: 'Modo de bajo consumo', d: 'Sin animaciones ni desenfoques: menos CPU y GPU. Se activa solo mientras juegas.', keys: ['lowResources'], node: sw('lowResources', 'Modo de bajo consumo') },
    { sec: 'java', ic: 'code', t: 'Argumentos de la JVM', d: 'Globales. Se rechazan -javaagent, -classpath y similares por seguridad.', keys: ['jvmArgs'], node: <textarea key={set.jvmArgs} className="textarea" style={{ width: 380 }} defaultValue={set.jvmArgs} onBlur={(e) => e.target.value !== set.jvmArgs && void p({ jvmArgs: e.target.value })} /> },
    { sec: 'appearance', ic: 'brush', t: 'Color de acento', d: 'Color de botones y selecciones.', keys: ['accent'], node: <div className="swatches">{ACCENTS.map(([k, c]) => <button key={k} aria-label={k} className={set.accent === k ? 'on' : ''} style={{ background: c }} onClick={() => void p({ accent: k })} />)}</div> },
    { sec: 'appearance', ic: 'grid', t: 'Estilo de botones', d: 'La forma de los botones en todo el cliente.', keys: ['buttonStyle'], node: <Sel value={set.buttonStyle} onChange={(v) => void p({ buttonStyle: v })} opts={[['rounded', 'Redondeado'], ['pill', 'Píldora'], ['square', 'Recto']]} /> },
    { sec: 'appearance', ic: 'zap', t: 'Animaciones', d: 'Transiciones suaves en la interfaz.', keys: ['animations'], node: sw('animations', 'Animaciones') },
    { sec: 'apis', ic: 'key', t: 'Client ID de Azure', d: 'Opcional: DailyClient ya trae uno configurado.', keys: ['msClientId'], node: txt('msClientId', 'Predeterminado de DailyClient') },
    { sec: 'apis', ic: 'link', t: 'Client ID de Discord', d: 'Opcional: ya viene configurado.', keys: ['discordClientId'], node: txt('discordClientId', 'Predeterminado de DailyClient') },
    { sec: 'apis', ic: 'key', t: 'API key de CurseForge', d: 'Se guarda cifrada. Necesaria para buscar en CurseForge.', keys: ['curseforgeKey'], node: txt('curseforgeKey', 'API key', true) },
    { sec: 'language', ic: 'globe', t: 'Idioma', d: 'Idioma de la interfaz', keys: ['language'], node: <Sel value={set.language} onChange={(v) => void p({ language: v })} opts={[['auto', 'Automático'], ['es', 'Español'], ['en', 'English']]} /> },
    { sec: 'minecraft', ic: 'rocket', t: 'Reparación automática', d: 'Re-descarga y verifica archivos dañados o perdidos antes de jugar.', keys: ['autoRepair'], node: sw('autoRepair', 'Reparación automática') },
    { sec: 'minecraft', ic: 'shield', t: 'Verificar integridad al jugar', d: 'Comprueba hashes de mods y packs antes de lanzar.', keys: ['checkIntegrityOnLaunch'], node: sw('checkIntegrityOnLaunch', 'Integridad') },
    { sec: 'minecraft', ic: 'list', t: 'Mostrar snapshots', d: 'Al crear instancias.', keys: ['showSnapshots'], node: sw('showSnapshots', 'Snapshots') },
    { sec: 'backups', ic: 'cloud', t: 'Copias automáticas', d: 'Se guardan por instancia. Gestiónalas en Ajustes de la instancia → Copias de seguridad.', keys: ['autoBackup'], node: <Sel value={set.autoBackup} onChange={(v) => void p({ autoBackup: v })} opts={[['off', 'Desactivadas'], ['before-launch', 'Antes de jugar'], ['after-close', 'Al cerrar']]} /> },
    { sec: 'backups', ic: 'folder', t: 'Incluir mundos', d: 'Pueden ocupar mucho espacio.', keys: ['autoBackupWorlds'], node: sw('autoBackupWorlds', 'Incluir mundos') },
    { sec: 'backups', ic: 'db', t: 'Copias automáticas a conservar', d: 'Las más antiguas se borran solas. Las copias manuales nunca se borran.', keys: ['autoBackupKeep'], node: <div className="row" style={{ width: 260 }}><input type="range" min={1} max={30} value={set.autoBackupKeep} onChange={(e) => void p({ autoBackupKeep: +e.target.value })} /><b style={{ minWidth: 24 }}>{set.autoBackupKeep}</b></div> }
  ]
  const same = (k: keyof Settings) => set[k] === def[k]
  const renderRow = (r: Row) => (
    <div className="srow" key={r.t + r.sec}><span className="ic"><Icon n={r.ic} size={22} /></span><div className="grow"><div className="t">{r.t}</div>{r.d && <div className="d">{r.d}</div>}</div>
      <div className="ctl">{r.node}{r.keys && <button className="reset" aria-label="Restablecer" title="Restablecer" disabled={r.keys.every(same)} onClick={() => void p(Object.fromEntries(r.keys!.map((k) => [k, def[k]])))}><Icon n="undo" size={16} /></button>}</div></div>)
  const simple = (r: { ic: IconName; t: string; d?: string; node?: ReactNode }, k?: string) => <div className="srow" key={k ?? r.t}><span className="ic"><Icon n={r.ic} size={22} /></span><div className="grow"><div className="t">{r.t}</div>{r.d && <div className="d">{r.d}</div>}</div>{r.node && <div className="ctl">{r.node}</div>}</div>

  const panel = (): ReactNode => {
    if (sec === 'storage') {
      const st = storage; const items: [string, number, IconName][] = st ? [['Instancias', st.instances, 'folder'], ['Minecraft (librerías y recursos)', st.game, 'db'], ['Java', st.java, 'code'], ['Copias de seguridad', st.backups, 'shield'], ['Caché (regenerable)', st.cache, 'refresh']] : []
      return <>{rows.filter((r) => r.sec === sec).map(renderRow)}{items.map(([t, n, ic]) => simple({ ic, t, node: <b>{fmtSize(n)}</b> }))}{!st && <div className="muted">Calculando…</div>}
        <div className="row" style={{ marginTop: 14 }}><button className="btn ghost" onClick={() => void invoke('app:openPath', 'root')}><Icon n="folder" size={16} />Abrir carpeta de datos</button>
          <button className="btn primary" onClick={() => void run(async () => { const n = await invoke('storage:clean'); setStorage(await invoke('storage:info')); s.toast('success', `Liberados ${fmtSize(n)}`) })}><Icon n="trash" size={16} />Limpiar caché</button></div></>
    }
    if (sec === 'accounts') return <>
      <div className="banner"><Icon n="shield" />El inicio de sesión se hace en la web oficial de Microsoft. DailyClient jamás te pedirá usuario, contraseña ni códigos 2FA, y nadie del equipo te los pedirá por Discord o correo.</div>
      {s.accounts.map((a) => simple({ ic: 'user', t: a.name, d: a.active ? 'Activa' : undefined, node: <>{!a.active && <button className="btn ghost sm" onClick={() => void invoke('accounts:select', a.id)}>Usar</button>}<button className="btn ghost sm" onClick={() => void invoke('accounts:remove', a.id)}><Icon n="logout" size={14} />Cerrar sesión</button><button className="btn danger sm" title="Cierra la sesión local y abre la página de Microsoft para revocar el acceso" onClick={() => void run(() => invoke('accounts:revoke', a.id))}>Revocar</button></> }, a.id))}
      <button className="btn primary" style={{ marginTop: 12 }} onClick={() => void s.login()}><Icon n="plus" size={18} />Añadir cuenta Microsoft</button></>
    if (sec === 'security') {
      const checks: [string, boolean][] = [['Tokens y ajustes cifrados (DPAPI)', info.secureStorage], ['Modo empaquetado (fuses y asar activos)', info.packaged], ['Actualizaciones firmadas configuradas', info.updatesSigned], ['Sin privilegios de administrador', !info.elevated]]
      return <>{info.elevated && <div className="banner"><Icon n="alert" />Estás ejecutando DailyClient como administrador. No es necesario y aumenta el riesgo: ciérralo y ábrelo normalmente.</div>}
        {checks.map(([l, ok]) => simple({ ic: ok ? 'check' : 'alert', t: l, node: <span className={`badge ${ok ? 'ok' : 'warn'}`}>{ok ? 'OK' : 'Revisar'}</span> }))}
        <div className="sect-label">Registro de seguridad</div><div className="log" data-notr>{slog.length ? slog.map((e) => `${fmtDate(e.ts)}  [${e.level}] ${e.code}  ${e.message}`).join('\n') : 'Sin eventos.'}</div></>
    }
    if (sec === 'logs') return <><div className="row" style={{ marginBottom: 12 }}><div className="seg">{(['debug', 'info', 'warn', 'error'] as const).map((l) => <button key={l} className={lv === l ? 'on' : ''} onClick={() => setLv(l)}>{l}</button>)}</div>
      <button className="btn ghost sm" onClick={() => invoke('logs:app', lv).then(setAlog)}><Icon n="refresh" size={16} />Actualizar</button>
      <button className="btn ghost sm" onClick={() => void invoke('app:openPath', 'logs')}><Icon n="folder" size={16} />Abrir carpeta de logs</button>
      <button className="btn ghost sm" onClick={() => void run(async () => { const f = await invoke('app:diagnostics'); if (f) s.toast('success', 'Informe guardado. No contiene tokens.') })}><Icon n="download" size={16} />Exportar informe</button></div>
      <div className="log" data-notr>{alog.length ? alog.map((e, i) => <div key={i} className={`log-line ${e.level}`}>{fmtDate(e.ts)} [{e.level}] {e.src}: {e.message}</div>) : 'Sin registros.'}</div></>
    if (sec === 'updates') return <>
      {!info.updatesConfigured && <div className="banner"><Icon n="alert" />Las actualizaciones automáticas aún no están configuradas (repositorio de GitHub). Ver README.</div>}
      {simple({ ic: 'refresh', t: 'Canal', d: 'Beta recibe cambios antes y puede ser inestable.', node: <Sel value={set.updateChannel} w={150} onChange={(v) => void p({ updateChannel: v })} opts={[['stable', 'Estable'], ['beta', 'Beta']]} /> })}
      {simple({ ic: 'info', t: `DailyClient ${info.versionLabel}`, d: `Versión instalada: ${info.version} · Electron ${info.electron}`, node: <button className="btn primary sm" disabled={checking} onClick={() => void run(async () => { setChecking(true); try { const u = await invoke('updates:check'); setUpd(u); if (!u?.newer) s.toast('success', 'Ya tienes la última versión') } finally { setChecking(false) } })}><Icon n="refresh" size={16} />{checking ? 'Comprobando…' : 'Buscar actualizaciones'}</button> })}
      {upd && <div className="panel" style={{ marginTop: 10 }}><div className="row"><b className="grow">{upd.newer ? 'Nueva versión' : 'Versión publicada'} {upd.version}</b><span className={`badge ${upd.signed ? 'ok' : ''}`}>{upd.signed ? 'Firma verificada' : 'Verificada por hash SHA-256'}</span></div>
        <p className="muted" style={{ margin: '8px 0 12px', whiteSpace: 'pre-wrap' }}>{pickLang(upd.notes, s.lang)}</p>
        <div className="row">{upd.newer && <button className="btn primary sm" disabled={s.game.status !== 'idle'} onClick={() => void run(() => invoke('updates:install', false))}>{info.portable ? 'Abrir página de descarga' : 'Instalar y reiniciar'}</button>}
          {upd.hasPrevious && !info.portable && <button className="btn ghost sm" onClick={() => void run(() => invoke('updates:install', true))}>Volver a la versión anterior</button>}</div></div>}
      {s.progress?.id === 'update' && <ProgressBar p={s.progress} />}</>
    if (sec === 'changelog') return <>{changelog.split(/^## /m).slice(1, 8).map((x) => { const [h, ...b] = x.split('\n'); return <div className="panel" key={h} style={{ marginBottom: 10 }}><b>DailyClient {h.trim()}</b><ul className="cl">{pickLang(b.join('\n'), s.lang).split('\n').filter((l) => l.trim().startsWith('-')).map((l, i) => <li key={i}>{l.replace(/^\s*-\s*/, '')}</li>)}</ul></div> })}</>
    return rows.filter((r) => r.sec === sec).map(renderRow)
  }
  const query = q.trim().toLowerCase(); const found = query ? rows.filter((r) => (r.t + ' ' + (r.d ?? '')).toLowerCase().includes(query)) : null
  const title = SECTIONS.flatMap((g) => g.items).find((i) => i[0] === sec)?.[2] ?? 'Ajustes'
  return (
    <div className="set-wrap">
      <aside className="set-side">
        <button className="set-back" onClick={onBack}><Icon n="arrowleft" size={16} />De vuelta a Inicio</button>
        {SECTIONS.map((g) => <div key={g.group}><div className="set-group">{g.group}</div>{g.items.map(([k, ic, l]) => <button key={k} className={`set-item ${sec === k && !found ? 'on' : ''}`} onClick={() => { setSec(k); setQ('') }}><Icon n={ic} size={20} />{l}</button>)}</div>)}
        <div className="set-foot"><div>DailyClient v{info.versionLabel} ({info.packaged ? 'release' : 'dev'})</div><div>{info.os}</div><div>{info.cpu}</div><div>Total RAM: {info.totalMemMb} MB</div></div>
      </aside>
      <main className="set-main">
        <div className="set-head"><h1 className="grow">{found ? 'Resultados' : title}</h1><label className="set-search"><Icon n="search" size={16} /><input placeholder="Buscar ajustes…" value={q} onChange={(e) => setQ(e.target.value)} /></label></div>
        {found ? (found.length ? found.map(renderRow) : <div className="muted">Sin resultados</div>) : panel()}
      </main>
    </div>
  )
}
