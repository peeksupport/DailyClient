import { useCallback, useEffect, useState } from 'react'
import type { BackupInfo, BackupScope, Instance } from '@shared/types'
import { Empty, Modal, ProgressBar, Setting, Switch } from './ui'
import { Icon } from './Icon'
import { errMsg, invoke } from '@/lib/api'
import { useStore } from '@/lib/store'
import { fmtDate, fmtSize, loaderName } from '@/lib/format'

const OPTS: [keyof BackupScope, string][] = [['worlds', 'Mundos'], ['mods', 'Mods'], ['config', 'Configuración'], ['resourcepacks', 'Resource packs y shaders']]
export function BackupManager({ inst, onClose }: { inst: Instance; onClose: () => void }) {
  const s = useStore(); const [list, setList] = useState<BackupInfo[] | null>(null); const [label, setLabel] = useState('')
  const [scope, setScope] = useState<BackupScope>({ worlds: true, mods: true, config: true, resourcepacks: true }); const [busy, setBusy] = useState(false); const [confirm, setConfirm] = useState<string | null>(null)
  const load = useCallback(async () => { try { setList(await invoke('backups:list', inst.id)) } catch (e) { s.toast('error', errMsg(e)) } }, [inst.id])
  useEffect(() => { void load() }, [load])
  const act = async (f: () => Promise<unknown>, ok?: string) => { setBusy(true); try { await f(); if (ok) s.toast('success', ok) } catch (e) { s.toast('error', errMsg(e)) } finally { setBusy(false); setConfirm(null); await load() } }
  const running = s.game.status !== 'idle' && s.game.instanceId === inst.id
  return (
    <Modal title={`Copias de seguridad · ${inst.name}`} wide onClose={onClose}>
      {running && <div className="banner"><Icon n="alert" />Minecraft está abierto con esta instancia. Ciérralo para crear o restaurar copias.</div>}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="checks">{OPTS.map(([k, l]) => <Setting key={k} title={l}><Switch label={l} on={scope[k]} onChange={(v) => setScope({ ...scope, [k]: v })} /></Setting>)}</div>
        <div className="row" style={{ marginTop: 12 }}><input className="input grow" maxLength={60} placeholder="Nombre de la copia (opcional)" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button className="btn primary" disabled={busy || running} onClick={() => void act(async () => { await invoke('backups:create', inst.id, scope, label || 'Copia manual'); setLabel('') }, 'Copia creada')}><Icon n="download" size={16} />Crear copia</button>
          <button className="btn ghost" disabled={busy} onClick={() => void act(async () => { const b = await invoke('backups:import', inst.id); if (b) s.toast('success', 'Copia importada') })}><Icon n="upload" size={16} />Importar</button></div>
        {busy && s.progress && <ProgressBar p={s.progress} />}
      </div>
      {list && list.length === 0 && <Empty icon="shield" title="Aún no hay copias" text="Crea una antes de probar mods nuevos o actualizar el juego." />}
      {list?.map((b) => (
        <div className="sec-row" key={b.id}>
          <div className="grow"><div style={{ fontWeight: 500 }}>{b.label} {b.auto && <span className="badge">Auto</span>}</div>
            <div className="hint">{fmtDate(b.createdAt)} · {fmtSize(b.size)} · {b.mcVersion} {loaderName(b.loader)}{b.worlds ? ` · ${b.worlds} mundos` : ''}</div></div>
          {confirm === b.id ? <><span className="muted">¿Reemplazar el contenido actual?</span><button className="btn ghost sm" onClick={() => setConfirm(null)}>No</button>
            <button className="btn primary sm" disabled={busy || running} onClick={() => void act(() => invoke('backups:restore', inst.id, b.id), 'Copia restaurada')}>Sí, restaurar</button></>
            : <><button className="btn primary sm" disabled={busy || running} onClick={() => setConfirm(b.id)}><Icon n="refresh" size={14} />Restaurar</button>
              <button className="icon-btn" aria-label="Exportar" disabled={busy} onClick={() => void act(async () => { if (await invoke('backups:export', inst.id, b.id)) s.toast('success', 'Copia exportada') })}><Icon n="upload" size={16} /></button>
              <button className="icon-btn" aria-label="Eliminar" disabled={busy} onClick={() => void act(() => invoke('backups:delete', inst.id, b.id), 'Copia eliminada')}><Icon n="trash" size={16} /></button></>}
        </div>))}
      <p className="hint" style={{ marginTop: 12 }}>Restaurar crea antes una copia automática del estado actual y verifica la integridad de la copia.</p>
    </Modal>
  )
}
