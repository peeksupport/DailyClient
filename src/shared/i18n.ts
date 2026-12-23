export type Dict = Record<string, string>
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/**
 * Traductor por texto fuente (español). Claves con {0}, {1}… se tratan como plantillas.
 * Lo que no está en el diccionario se deja tal cual (nombres de mods, textos de usuarios, etc.).
 */
export function makeTranslator(dict: Dict): (s: string) => string {
  const exact = new Map<string, string>(); const pats: [RegExp, string, number][] = []
  for (const [k, v] of Object.entries(dict)) {
    if (/\{\d+\}/.test(k)) pats.push([new RegExp('^' + k.split(/(\{\d+\})/).map((p) => (/^\{\d+\}$/.test(p) ? '([\\s\\S]+?)' : esc(p))).join('') + '$'), v, k.replace(/\{\d+\}/g, '').length])
    else exact.set(k, v)
  }
  pats.sort((a, b) => b[2] - a[2])
  const cache = new Map<string, string>()
  const tr = (s: string): string => {
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/)!; const core = m[2]
    if (!core) return s
    let out = cache.get(core)
    if (out === undefined) {
      out = exact.get(core)
      if (out === undefined) for (const [re, v] of pats) { const r = core.match(re); if (r) { out = v.replace(/\{(\d+)\}/g, (_, i) => tr(r[+i + 1] ?? '')); break } }
      out ??= core; if (cache.size < 5000) cache.set(core, out)
    }
    return m[1] + out + m[3]
  }
  return tr
}
