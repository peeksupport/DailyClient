import { useState } from 'react'
import type { Settings } from '@shared/types'
import { Icon } from '@/components/Icon'
import { Star } from '@/components/Star'
import { Toasts } from '@/components/ui'
import { invoke } from '@/lib/api'
import { useStore } from '@/lib/store'

const STYLES: [Settings['buttonStyle'], string][] = [['rounded', 'Redondeado'], ['pill', 'Píldora'], ['square', 'Recto']]
const TITLES = ['Elige tu idioma', 'Elige el estilo de tus botones', 'Inicia sesión con Microsoft']

/** Bienvenida de primer uso: idioma → estilo de botones → cuenta de Microsoft. */
export function Welcome() {
  const s = useStore(); const set = s.settings!
  const [step, setStep] = useState(0); const [busy, setBusy] = useState(false); const [tried, setTried] = useState(false)
  async function login() { setBusy(true); try { await s.login() } finally { setBusy(false); setTried(true) } }
  const finish = () => void s.patchSettings({ onboarded: true })
  return (
    <div className={`app welcome ${set.animations === false ? 'no-anim' : ''}`}>
      <div className="w-bar">
        <button className="icon-btn" aria-label="Minimizar" onClick={() => void invoke('win:minimize')}><Icon n="min" /></button>
        <button className="icon-btn" aria-label="Maximizar" onClick={() => void invoke('win:toggleMaximize')}><Icon n="max" size={16} /></button>
        <button className="icon-btn close" aria-label="Cerrar" onClick={() => void invoke('win:close')}><Icon n="x" /></button>
      </div>
      <aside className="w-brand"><Star className="w-star" /><div className="w-name">DailyClient</div><div className="muted">Daily Studios</div></aside>
      <section className="w-main">
        <div className="w-steps" aria-hidden="true">{TITLES.map((t, i) => <i key={t} className={i <= step ? 'on' : ''} />)}</div>
        <div className="hint">{`Paso ${step + 1} de ${TITLES.length}`}</div>
        <h1>{TITLES[step]}</h1>
        {step === 0 && <div className="w-choices" data-notr>{(['es', 'en'] as const).map((l) => (
          <button key={l} className={`w-choice ${s.lang === l ? 'on' : ''}`} aria-pressed={s.lang === l} onClick={() => void s.patchSettings({ language: l })}>
            <b>{l === 'es' ? 'Español' : 'English'}</b><span>{l === 'es' ? 'El cliente en español' : 'The client in English'}</span></button>))}</div>}
        {step === 1 && <div className="w-choices">{STYLES.map(([k, label]) => (
          <button key={k} className={`w-choice ${set.buttonStyle === k ? 'on' : ''}`} aria-pressed={set.buttonStyle === k} onClick={() => void s.patchSettings({ buttonStyle: k })}>
            <span className={`w-sample ${k}`}>Lanzar</span><b>{label}</b></button>))}</div>}
        {step === 2 && (s.active
          ? <div className="w-account">{s.avatar ? <img className="avatar big" src={s.avatar} alt="" /> : <div className="avatar big" />}<div><div className="hint">Sesión iniciada como</div><b data-notr>{s.active.name}</b></div></div>
          : <div><p className="muted">Se abrirá la página oficial de Microsoft en tu navegador. DailyClient nunca ve tu contraseña.</p>
              <button className="btn primary lg" disabled={busy} onClick={() => void login()}>{busy ? 'Esperando al navegador…' : 'Iniciar sesión con Microsoft'}</button></div>)}
        <div className="w-foot">
          {step > 0 && <button className="btn ghost" onClick={() => setStep(step - 1)}>Atrás</button>}
          <span className="grow" />
          {step < 2 && <button className="btn primary" onClick={() => { if (step === 0) void s.patchSettings({ language: s.lang }); setStep(step + 1) }}>Continuar</button>}
          {step === 2 && s.active && <button className="btn primary" onClick={finish}>Entrar a DailyClient</button>}
          {step === 2 && !s.active && tried && !busy && <button className="link" onClick={finish}>Continuar sin iniciar sesión</button>}
        </div>
      </section>
      <Toasts />
    </div>
  )
}
