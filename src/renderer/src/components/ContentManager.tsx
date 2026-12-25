import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ContentIssue, ContentItem, Instance, ModProfile, ModUpdate } from '@shared/types'
import { Modal, Switch, Empty } from './ui'
import { Icon } from './Icon'
import { errMsg, invoke, pathOf } from '@/lib/api'
import { Search } from '@/pages/Search'
import { useStore } from '@/lib/store'
import { fmtSize } from '@/lib/format'

type Tab = ContentItem['type']; type Filter = 'all' | 'on' | 'off' | 'upd' | 'bad'
const TABS: [Tab, string][] = [['mod', 'Mods'], ['resourcepack', 'Paquetes de recursos'], ['shader', 'Shaders']]
const FILTERS: [Filter, string][] = [['all', 'Todos'], ['on', 'Activados'], ['off', 'Desactivados'], ['upd', 'Con actualización'], ['bad', 'Con problemas']]

/** Lista de mods / texturas / sombreadores (sin marco): se usa dentro de la página de la instancia y del diálogo. */
export function ContentView({ inst, tab }: { inst: Instance; tab: Tab }) {
  const s = useStore(); const [items, setItems] = useState<ContentItem[] | null>(null); const [issues, setIssues] = useState<ContentIssue[]>([]); const [ups, setUps] = useState<Record<string, ModUpdate>>({})
  const [prof, setProf] = useState<{ active?: string; profiles: ModProfile[] }>({ profiles: [] }); const [filter, setFilter] = useState<Filter>('all'); const [cat, setCat] = useState(''); const [q, setQ] = useState('')
  const [busy, setBusy] = useState<string | null>(null); const [checking, setChecking] = useState(false); const [pname, setPname] = useState('')
  const [adding, setAdding] = useState(false); const [over, setOver] = useState(false)
  const noMods = tab === 'mod' && inst.loader === 'vanilla'
  const addLocal = async (paths?: string[]) => {
    try { const n = await invoke('content:add', inst.id, tab, paths); if (n) s.toast('success', `${n} archivos añadidos`) } catch (e) { s.toast('error', errMsg(e)) }
    await load()
  }
  const load = useCallback(async () => {
    try { const [i, is, p] = await Promise.all([invoke('content:list', inst.id), invoke('content:issues', inst.id), invoke('profiles:list', inst.id)]); setItems(i); setIssues(is); setProf(p) } catch (e) { s.toast('error', errMsg(e)) }
  }, [inst.id])
  const check = useCallback(async (quiet = false) => {
    setChecking(true)
    try { const u = await invoke('content:updates', inst.id); setUps(Object.fromEntries(u.map((x) => [x.path, x]))); if (!quiet) s.toast(u.length ? 'info' : 'success', u.length ? `${u.length} mods con actualización` : 'Todos tus mods están al día') }
    catch (e) { if (!quiet) s.toast('error', errMsg(e)) } finally { setChecking(false) }
  }, [inst.id])
  useEffect(() => { void load().then(() => check(true)) }, [load, check])
  const act = async (key: string, f: () => Promise<unknown>, ok?: string) => { setBusy(key); try { await f(); if (ok) s.toast('success', ok); await load() } catch (e) { s.toast('error', errMsg(e)) } finally { setBusy(null) } }
  const bad = useMemo(() => new Set(issues.map((i) => i.path).filter(Boolean)), [issues])
  const cats = useMemo(() => [...new Set((items ?? []).flatMap((i) => i.categories ?? []))].sort(), [items])
  const list = (items ?? []).filter((i) => i.type === tab && (i.title ?? i.name).toLowerCase().concat(i.name.toLowerCase(), (i.author ?? '').toLowerCase()).includes(q.toLowerCase())
    && (filter === 'all' || (filter === 'on' && i.enabled) || (filter === 'off' && !i.enabled) || (filter === 'upd' && ups[i.path]) || (filter === 'bad' && bad.has(i.path))) && (!cat || i.categories?.includes(cat)))
  const nUp = Object.keys(ups).length
  return (
    <div className={`dropzone ${over ? 'over' : ''}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); const p = Array.from(e.dataTransfer.files).map(pathOf); if (p.length) void addLocal(p) }}>
      {noMods ? <div className="banner"><Icon n="alert" />Esta instancia es Vanilla: los mods necesitan Fabric, Quilt, Forge o NeoForge.</div>
        : <div className="add-bar">
          <button className="btn primary" onClick={() => setAdding(true)}><Icon n="plus" size={18} />{tab === 'mod' ? 'Añadir mods' : tab === 'shader' ? 'Añadir shaders' : 'Añadir texturas'}</button>
          <button className="btn ghost" onClick={() => void addLocal()}><Icon n="folder" size={18} />Desde mi PC</button>
          <span className="hint">También puedes arrastrar los archivos aquí.</span></div>}
      {adding && <Modal title={`Añadir a ${inst.name}`} wide onClose={() => { setAdding(false); void load() }}><Search instance={inst} only={tab} /></Modal>}
      {issues.length > 0 && <div className="panel" style={{ marginBottom: 12 }}><b><Icon n="alert" size={16} /> {issues.length} {issues.length === 1 ? 'problema detectado' : 'problemas detectados'}</b>
        {issues.slice(0, 6).map((i, k) => <div key={k} className={`issue ${i.level}`}>• {i.message}</div>)}{issues.length > 6 && <div className="hint">y {issues.length - 6} más…</div>}</div>}
      <div className="toolbar">
        <input className="input grow" style={{ minWidth: 180 }} placeholder="Buscar por nombre, archivo o autor…" value={q} onChange={(e) => setQ(e.target.value)} />
        {cats.length > 0 && <select className="select" style={{ width: 160 }} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas las categorías</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>}
        {tab === 'mod' && <button className="btn ghost sm" disabled={checking} onClick={() => void check()}><Icon n="refresh" size={16} />{checking ? 'Comprobando…' : 'Buscar actualizaciones'}</button>}
        {nUp > 0 && <button className="btn primary sm" disabled={!!busy} onClick={() => void act('all', async () => { const n = await invoke('content:updateAll', inst.id); setUps({}); s.toast('success', `${n} mods actualizados`) })}>{busy === 'all' ? 'Actualizando…' : `Actualizar todo (${nUp})`}</button>}
      </div>
      <div className="toolbar"><div className="chips">{FILTERS.map(([k, l]) => <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}</div>
        {tab === 'mod' && <div className="row" style={{ marginLeft: 'auto' }}>
          <select className="select" style={{ width: 150 }} value={prof.active ?? ''} onChange={(e) => e.target.value && void act('prof', () => invoke('profiles:apply', inst.id, e.target.value), `Perfil «${e.target.value}» aplicado`)}><option value="">Perfil de mods…</option>{prof.profiles.map((p) => <option key={p.name}>{p.name}</option>)}</select>
          <input className="input" style={{ width: 130 }} maxLength={30} placeholder="Nuevo perfil" value={pname} onChange={(e) => setPname(e.target.value)} />
          <button className="btn ghost sm" disabled={!pname.trim()} onClick={() => void act('prof', async () => { await invoke('profiles:save', inst.id, pname); setPname('') }, 'Perfil guardado')}>Guardar</button>
          {prof.active && <button className="icon-btn" aria-label="Eliminar perfil" onClick={() => void act('prof', () => invoke('profiles:delete', inst.id, prof.active!))}><Icon n="trash" size={16} /></button>}</div>}
      </div>
      {items && list.length === 0 && <Empty icon="folder" title="Nada por aquí" text="Añade contenido con los botones de arriba o cambia los filtros." />}
      {list.map((i) => (
        <div key={i.path} className={`mod-card ${i.enabled ? '' : 'off'} ${bad.has(i.path) ? 'bad' : ''}`}>
          {i.icon ? <img className="mod-ico" src={i.icon} alt="" /> : <div className="mod-ico"><Icon n="folder" size={20} /></div>}
          <div className="mod-main">
            <div className="mod-title">{i.title ?? i.name}{i.version && <span className="badge">v{i.version}</span>}
              <span className={`badge ${i.tracked ? 'ok' : 'warn'}`}>{i.tracked ? 'Verificado' : 'Manual'}</span>{!i.enabled && <span className="badge">Desactivado</span>}{bad.has(i.path) && <span className="badge crit">Problema</span>}</div>
            <div className="hint">{i.author ? `${i.author} · ` : ''}{i.name} · {fmtSize(i.size)}</div>
            {i.description && <div className="clamp2">{i.description}</div>}
          </div>
          <div className="mod-side"><div className="row">
            {i.type === 'mod' && <Switch label={`Activar ${i.name}`} on={i.enabled} onChange={() => void act(i.path, () => invoke('content:toggle', inst.id, i.path))} />}
            <button className="icon-btn" aria-label={`Eliminar ${i.name}`} disabled={busy === i.path} onClick={() => void act(i.path, () => invoke('content:remove', inst.id, i.path), 'Eliminado')}><Icon n="trash" size={16} /></button></div>
            {ups[i.path] && <button className="btn primary sm" disabled={busy === i.path} onClick={() => void act(i.path, () => invoke('content:update', inst.id, i.path), `${i.title ?? i.name} actualizado`)}>{busy === i.path ? 'Actualizando…' : `Actualizar → ${ups[i.path].latest}`}</button>}</div>
        </div>))}
    </div>
  )
}

export function ContentManager({ inst, onClose }: { inst: Instance; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('mod')
  return (
    <Modal title={`Contenido · ${inst.name}`} wide onClose={onClose} tabs={<div className="tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>}>
      <ContentView inst={inst} tab={tab} />
    </Modal>
  )
}
