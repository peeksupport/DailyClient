export const fmtSize = (n: number) => (n > 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
import { getLang } from './i18n'
export const fmtNum = (n: number) => new Intl.NumberFormat(getLang(), { notation: 'compact' }).format(n)
export function fmtTime(ms: number): string {
  const m = Math.floor(ms / 60000)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}
export const fmtDate = (ts: number) => new Date(ts).toLocaleString(getLang(), { dateStyle: 'medium', timeStyle: 'short' })
const LN: Record<string, string> = { vanilla: 'Vanilla', fabric: 'Fabric', quilt: 'Quilt', forge: 'Forge', neoforge: 'NeoForge' }
export const loaderName = (l: string) => LN[l] ?? l
