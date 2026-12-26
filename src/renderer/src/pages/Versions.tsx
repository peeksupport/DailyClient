import { useState } from 'react'
import { Icon } from '@/components/Icon'
import { CreateInstance } from '@/components/InstanceDialogs'
import { Empty } from '@/components/ui'
import { errMsg, invoke } from '@/lib/api'
import { useStore } from '@/lib/store'
import { fmtTime, loaderName } from '@/lib/format'
import type { Page } from '@/components/TitleBar'
import type { InstTab } from './InstancePage'
import { CardArt } from '@/lib/art'

export function Versions({ go, openInstance }: { go: (p: Page) => void; openInstance: (id: string, tab?: InstTab) => void }) {
  const s = useStore(); const [create, setCreate] = useState(false)
  async function imp() { try { const i = await invoke('instances:import'); if (i) { await s.refreshInstances(); s.select(i.id); s.toast('success', `Importada: ${i.name}`) } } catch (e) { s.toast('error', errMsg(e)) } }
  return (
    <div className="page">
      <div className="page-head"><h1>Versiones</h1>
        <button className="btn ghost" onClick={() => void imp()}><Icon n="download" size={18} />Importar</button>
        <button className="btn primary" onClick={() => setCreate(true)}><Icon n="plus" size={18} />Nueva instancia</button></div>
      {s.instances.length === 0 ? <Empty icon="folder" title="Aún no tienes instancias" text="Cada instancia tiene su propia carpeta, mods y ajustes. No toca tu .minecraft." action={<button className="btn primary" onClick={() => setCreate(true)}>Crear la primera</button>} /> : (
        <div className="grid">{s.instances.map((i) => (
          <div key={i.id} className="panel inst-card" style={{ ['--hue' as string]: i.hue }}>
            <div className="thumb"><CardArt mc={i.mcVersion} /></div>
            <div className="row"><h3 className="grow">{i.name}</h3>{s.selected?.id === i.id && <span className="badge ok">Seleccionada</span>}</div>
            <div className="muted">{i.mcVersion} · {loaderName(i.loader)} · {(i.ramMb / 1024).toFixed(1)} GB</div>
            <div className="hint">{i.playtimeMs ? `Jugado ${fmtTime(i.playtimeMs)}` : 'Sin jugar todavía'}</div>
            <div className="row" style={{ marginTop: 'auto' }}>
              <button className="btn primary sm" onClick={() => { s.select(i.id); go('home') }}><Icon n="play" size={14} />Elegir</button>
              <button className="btn ghost sm" onClick={() => go('search')} onMouseDown={() => s.select(i.id)}><Icon n="plus" size={14} />Mods</button>
              <button className="btn ghost sm square" style={{ marginLeft: 'auto', width: 32 }} aria-label="Ajustes" onClick={() => openInstance(i.id)}><Icon n="sliders" size={16} /></button>
            </div>
          </div>))}</div>)}
      {create && <CreateInstance onClose={() => setCreate(false)} />}
    </div>
  )
}
