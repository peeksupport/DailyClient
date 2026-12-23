import { useEffect, useMemo, useState } from 'react'
import type { Instance, IntegrityIssue, Loader, McVersion } from '@shared/types'
import { Modal, Setting, Switch } from './ui'
import { Icon } from './Icon'
import { errMsg, invoke } from '@/lib/api'
import { useStore } from '@/lib/store'
import { loaderName } from '@/lib/format'

export function CreateInstance({ onClose }: { onClose: () => void }) {
  const s = useStore(); const [versions, setVersions] = useState<McVersion[]>([])
  const [name, setName] = useState(''); const [mc, setMc] = useState(''); const [loader, setLoader] = useState<Loader>('fabric')
  const [snap, setSnap] = useState(!!s.settings?.showSnapshots); const [ram, setRam] = useState(s.settings?.defaultRamMb ?? 4096)
  const [ok, setOk] = useState<boolean | null>(null); const [busy, setBusy] = useState(false)
  const [lvs, setLvs] = useState<string[]>([]); const [lv, setLv] = useState('')
  useEffect(() => { invoke('versions:list').then((v) => { setVersions(v); setMc(v.find((x) => x.type === 'release')?.id ?? '') }).catch((e) => s.toast('error', errMsg(e))) }, [])
  const list = useMemo(() => versions.filter((v) => v.type === 'release' || (snap && v.type === 'snapshot')), [versions, snap])
  useEffect(() => {
    setOk(null); setLvs([]); setLv(''); if (!mc || loader === 'vanilla') { setOk(true); return }
    invoke('loaders:versions', loader, mc).then((l) => { setOk(l.length > 0); setLvs(l.slice(0, 40)); setLv(l[0] ?? '') }).catch(() => { setOk(false); setLvs([]) })
  }, [mc, loader])
  const max = Math.min(32768, s.info?.totalMemMb ?? 16384)
  async function create() {
    setBusy(true)
    try { const i = await invoke('instances:create', { name: name || `${loaderName(loader)} ${mc}`, mcVersion: mc, loader, ramMb: ram, loaderVersion: lv || undefined }); await s.refreshInstances(); s.select(i.id); onClose() }
    catch (e) { s.toast('error', errMsg(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title="Nueva instancia" onClose={onClose} foot={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy || !mc || ok === false} onClick={create}>Crear instancia</button></>}>
      <div className="field"><label>Nombre</label><input className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mi instancia" /></div>
      <div className="field"><label>Mod loader</label><div className="seg">{(['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'] as Loader[]).map((l) => <button key={l} className={loader === l ? 'on' : ''} onClick={() => setLoader(l)}>{loaderName(l)}</button>)}</div></div>
      <div className="field"><label>Versión de Minecraft</label>
        <select className="select" value={mc} onChange={(e) => setMc(e.target.value)}>{list.map((v) => <option key={v.id} value={v.id}>{v.id}{v.type === 'snapshot' ? ' (snapshot)' : ''}</option>)}</select>
        {ok === false && <span className="hint" style={{ color: 'var(--warning)' }}>{loaderName(loader)} no está disponible para esta versión.</span>}
      </div>
      {lvs.length > 0 && <div className="field"><label>Versión de {loaderName(loader)}</label><select className="select" value={lv} onChange={(e) => setLv(e.target.value)}>{lvs.map((v, i) => <option key={v} value={v}>{v}{i === 0 ? ' (más reciente)' : ''}</option>)}</select>{(loader === 'forge' || loader === 'neoforge') && <span className="hint">Se instalará con el instalador oficial la primera vez que juegues.</span>}</div>}
      <Setting title="Mostrar snapshots"><Switch on={snap} onChange={setSnap} label="Snapshots" /></Setting>
      <div className="field" style={{ marginTop: 16 }}><label>Memoria RAM: {(ram / 1024).toFixed(1)} GB</label><input type="range" min={1024} max={max} step={512} value={Math.min(ram, max)} onChange={(e) => setRam(+e.target.value)} /></div>
    </Modal>
  )
}

export function IntegrityPrompt({ issues, onClose, onRepairPlay, onPlay }: { issues: IntegrityIssue[]; onClose: () => void; onRepairPlay: () => void; onPlay: () => void }) {
  return (
    <Modal title="Archivos modificados" onClose={onClose} foot={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn ghost" onClick={onPlay}>Jugar igualmente</button><button className="btn primary" onClick={onRepairPlay}>Reparar y jugar</button></>}>
      <div className="banner"><Icon n="alert" />DailyClient detectó cambios que no hizo él. Pueden ser un mod corrupto o un archivo manipulado.</div>
      {issues.map((i) => <div className="sec-row" key={i.path}><span className="badge crit">{i.kind}</span><span className="grow">{i.path}</span></div>)}
    </Modal>
  )
}
