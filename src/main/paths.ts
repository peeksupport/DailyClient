import { app } from 'electron'
import { join, resolve, sep } from 'path'
import { mkdirSync } from 'fs'

const root = () => join(app.getPath('appData'), 'DailyClient')
/** Todo vive en %APPDATA%/DailyClient. Nunca se toca el .minecraft vanilla. */
export const P = {
  get root() { return root() },
  get game() { return join(root(), 'game') },
  get instances() { return join(root(), 'instances') },
  get logs() { return join(root(), 'logs') },
  get runtime() { return join(root(), 'runtime') },
  get skins() { return join(root(), 'skins') },
  get updates() { return join(root(), 'updates') },
  get backups() { return join(root(), 'backups') },
  get tmp() { return join(root(), 'tmp') },
  get config() { return join(root(), 'config') }
}
export function ensureDirs(): void {
  for (const d of [P.root, P.game, P.instances, P.logs, P.runtime, P.skins, P.updates, P.tmp, P.config, P.backups]) mkdirSync(d, { recursive: true })
}
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export function assertId(id: unknown): string {
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new Error('Identificador inválido')
  return id
}
export const instanceDir = (id: string) => join(P.instances, assertId(id))
export const gameDir = (id: string) => join(instanceDir(id), 'minecraft')
export function isInside(parent: string, child: string): boolean {
  const r = resolve(child), p = resolve(parent)
  return r === p || r.startsWith(p + sep)
}
/** Une una ruta relativa impidiendo path traversal, rutas absolutas y streams alternos (':'). */
export function safeJoin(base: string, rel: string): string {
  if (rel.includes(':') || rel.includes('\0')) throw new Error('Ruta no permitida')
  const full = resolve(base, rel)
  if (!isInside(base, full) || full === resolve(base)) throw new Error('Ruta fuera del directorio permitido')
  return full
}
