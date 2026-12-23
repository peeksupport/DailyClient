import { Modal } from './ui'
import { useStore } from '@/lib/store'

/** Las notas pueden traer un bloque «### EN» con la versión en inglés. */
export const pickLang = (text: string, lang: 'es' | 'en'): string => { const [es, en] = text.split(/^### EN\s*$/m); return lang === 'en' && en?.trim() ? en : es }

/** Muestra notas de versión: las líneas que empiezan por «-» son viñetas; el resto, párrafos. Siempre texto plano (sin HTML). */
export function NotesModal({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const s = useStore(); const lines = pickLang(text, s.lang).split('\n').map((l) => l.trim()).filter(Boolean)
  return (
    <Modal title={title} onClose={onClose} foot={<button className="btn primary" onClick={onClose}>Entendido</button>}>
      {lines.length === 0 ? <p className="muted">Sin notas para esta versión.</p> : <ul style={{ paddingLeft: 20, display: 'grid', gap: 8 }}>{lines.map((l, i) => <li key={i} style={{ listStyle: l.startsWith('-') ? 'disc' : 'none', marginLeft: l.startsWith('-') ? 0 : -20 }}>{l.replace(/^-\s*/, '')}</li>)}</ul>}
    </Modal>
  )
}
