import { makeTranslator } from '@shared/i18n'
import { EN } from './en'

/** Idioma de la interfaz: el texto fuente está en español y se traduce al inglés en el DOM (texto, placeholder, title, aria-label). */
export type Lang = 'es' | 'en'
let lang: Lang = 'es'; let tr = (s: string) => s; let observer: MutationObserver | null = null
const ATTRS = ['placeholder', 'title', 'aria-label']
const textRec = new WeakMap<Text, { src: string; out: string }>()
const attrRec = new WeakMap<Element, Record<string, { src: string; out: string }>>()
export const getLang = () => lang
export const resolveLang = (s: 'auto' | 'es' | 'en'): Lang => (s === 'auto' ? (navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en') : s)
const skip = (n: Node) => !!(n.parentElement?.closest('[data-notr],script,style'))

function doText(n: Text): void {
  if (skip(n)) return
  const v = n.nodeValue ?? ''; const rec = textRec.get(n); const src = rec && v === rec.out ? rec.src : v
  const out = lang === 'en' ? tr(src) : src
  if (out !== v) n.nodeValue = out
  if (out !== src || rec) textRec.set(n, { src, out })
}
function doAttrs(el: Element): void {
  if (el.closest('[data-notr]')) return
  const recs = attrRec.get(el) ?? {}
  for (const a of ATTRS) {
    const v = el.getAttribute(a); if (v === null) continue
    const r = recs[a]; const src = r && v === r.out ? r.src : v; const out = lang === 'en' ? tr(src) : src
    if (out !== v) el.setAttribute(a, out)
    recs[a] = { src, out }
  }
  attrRec.set(el, recs)
}
function walk(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text)
  if (root.nodeType !== Node.ELEMENT_NODE) return
  const el = root as Element; doAttrs(el)
  el.querySelectorAll('[placeholder],[title],[aria-label]').forEach(doAttrs)
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n: Node | null
  while ((n = w.nextNode())) doText(n as Text)
}
export function setLanguage(l: Lang): void {
  lang = l; tr = makeTranslator(EN); document.documentElement.lang = l
  try { localStorage.setItem('dc.lang', l) } catch { /* noop */ }
  if (!observer) {
    observer = new MutationObserver((recs) => {
      observer!.disconnect()
      for (const r of recs) {
        if (r.type === 'characterData') doText(r.target as Text)
        else if (r.type === 'attributes') doAttrs(r.target as Element)
        else r.addedNodes.forEach(walk)
      }
      observer!.observe(document.body, OPTS)
    })
    observer.observe(document.body, OPTS)
  }
  walk(document.body)
}
const OPTS: MutationObserverInit = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }
/** Para textos generados por código (toasts, etc.) cuando se necesita la cadena traducida directamente. */
export const t = (s: string) => (lang === 'en' ? tr(s) : s)
