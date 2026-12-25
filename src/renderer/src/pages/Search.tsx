import { useEffect, useRef, useState } from 'react'
import type { Instance, ModHit, Provider, ProjectType } from '@shared/types'
import { Icon } from '@/components/Icon'
import { Empty } from '@/components/ui'
import { errMsg, invoke } from '@/lib/api'
import { useStore } from '@/lib/store'
import { fmtNum } from '@/lib/format'

const CATS = ['adventure', 'decoration', 'equipment', 'food', 'library', 'magic', 'mobs', 'optimization', 'storage', 'technology', 'transportation', 'utility', 'worldgen']
const TYPES: [ProjectType, string][] = [['mod', 'Mods'], ['modpack', 'Modpacks'], ['resourcepack', 'Paquetes de recursos'], ['shader', 'Shaders']]
export function Search({ instance, only }: { instance?: Instance; only?: ProjectType } = {}) {
  const s = useStore(); const inst = instance ?? s.selected
  const [done, setDone] = useState<Set<string>>(new Set())
  const refreshDone = () => { if (inst) invoke('content:list', inst.id).then((l) => setDone(new Set(l.map((i) => i.projectId ?? '').filter(Boolean)))).catch(() => undefined) }
  useEffect(refreshDone, [inst?.id])
  const [provider, setProvider] = useState<Provider>('modrinth'); const [type, setType] = useState<ProjectType>(only ?? 'mod'); const [q, setQ] = useState('')
  const [cat, setCat] = useState(''); const [hits, setHits] = useState<ModHit[]>([]); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(false); const [busy, setBusy] = useState<string | null>(null)
  const seq = useRef(0)
  async function load(offset: number) {
    if (!inst) return
    const my = ++seq.current; setLoading(true)
    try {
      const r = await invoke('mods:search', { provider, query: q, type, mcVersion: type === 'modpack' ? undefined : inst.mcVersion, loader: type === 'modpack' ? undefined : inst.loader, offset, category: provider === 'modrinth' && cat ? cat : undefined })
      if (my !== seq.current) return
      setHits(offset ? (h) => [...h, ...r.hits] : r.hits); setTotal(r.total)
    } catch (e) { if (my === seq.current) { s.toast('error', errMsg(e)); setHits([]) } } finally { if (my === seq.current) setLoading(false) }
  }
  useEffect(() => { const t = setTimeout(() => void load(0), 350); return () => clearTimeout(t) }, [q, provider, type, cat, inst?.id])
  async function install(h: ModHit) {
    if (!inst) return; setBusy(h.id)
    try { const f = await invoke('mods:install', { provider: h.provider, projectId: h.id, type: h.projectType, instanceId: inst.id, meta: { title: h.title, author: h.author, description: h.description, iconUrl: h.iconUrl, categories: h.categories } }); if (h.projectType === 'modpack') { await s.refreshInstances(); s.toast('success', `Modpack «${f[0]?.name ?? h.title}» instalado como nueva instancia`) } else s.toast('success', `${h.title} instalado${f.length > 1 ? ` (+${f.length - 1} dependencias)` : ''}`) }
    catch (e) { s.toast('error', errMsg(e)) } finally { setBusy(null); refreshDone() }
  }
  if (!inst) return <div className="page"><Empty icon="search" title="Primero crea una instancia" text="Los mods se instalan dentro de una instancia concreta." /></div>
  return (
    <div className={only ? 'embed' : 'page'}>
      {!only && <div className="page-head"><h1>Buscar</h1><span className="muted">{type === 'modpack' ? 'Los modpacks crean una instancia nueva' : <>Instalando en <b>{inst.name}</b> ({inst.mcVersion})</>}</span></div>}
      <div className="row wrap" style={{ marginBottom: 16 }}>
        <div className="seg">{(['modrinth', 'curseforge'] as Provider[]).map((p) => <button key={p} className={provider === p ? 'on' : ''} onClick={() => setProvider(p)}>{p === 'modrinth' ? 'Modrinth' : 'CurseForge'}</button>)}</div>
        {!only && <div className="seg">{TYPES.map(([k, l]) => <button key={k} className={type === k ? 'on' : ''} onClick={() => setType(k)}>{l}</button>)}</div>}
        {provider === 'modrinth' && <select className="select" style={{ width: 170 }} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas las categorías</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select>}
        <input className="input grow" style={{ minWidth: 220 }} placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="panel" style={{ padding: 0 }}>
        {hits.length === 0 && !loading && <Empty icon="search" title="Sin resultados" text={provider === 'curseforge' ? 'Revisa tu API key de CurseForge en Ajustes → APIs o prueba otra búsqueda.' : 'Prueba con otra búsqueda.'} />}
        {hits.map((h) => (
          <div className="result" key={`${h.provider}${h.id}`}>
            {h.iconUrl ? <img src={h.iconUrl} alt="" /> : <div className="ph" />}
            <div className="grow"><h4>{h.title} <span className="muted">· {h.author}</span></h4><p>{h.description}</p><span className="hint"><Icon n="download" size={12} /> {fmtNum(h.downloads)}</span></div>
            <button className="btn primary sm" disabled={busy === h.id || done.has(h.id)} onClick={() => void install(h)}>{done.has(h.id) ? 'Instalado' : busy === h.id ? 'Instalando…' : type === 'modpack' ? 'Crear instancia' : 'Instalar'}</button>
          </div>))}
      </div>
      {hits.length < total && <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}><button className="btn ghost" disabled={loading} onClick={() => void load(hits.length)}>{loading ? 'Cargando…' : 'Cargar más'}</button></div>}
    </div>
  )
}
