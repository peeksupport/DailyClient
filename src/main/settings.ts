import os from 'os'
import { join } from 'path'
import type { Settings } from '@shared/types'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import { P } from './paths'
import { readSecure, writeSecure } from './secure-store'

/** RAM recomendada: un cuarto de la memoria del equipo, entre 2 y 4 GB (para no ahogar al sistema). */
export const recommendedRam = () => Math.min(4096, Math.max(2048, Math.round(os.totalmem() / 1048576 / 4 / 512) * 512))
let cache: Settings | null = null
const file = () => join(P.config, 'settings.enc')
const oneOf = <T extends string>(v: T, list: readonly T[], d: T): T => (list.includes(v) ? v : d)

export function getSettings(): Settings {
  return (cache ??= { ...DEFAULT_SETTINGS, defaultRamMb: recommendedRam(), ...readSecure<Partial<Settings>>(file(), {}) })
}
export function setSettings(patch: Partial<Settings>): Settings {
  const cur = getSettings(); const next: Settings = { ...cur }
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULT_SETTINGS) || typeof v !== typeof (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[k]) continue
    ;(next as unknown as Record<string, unknown>)[k] = v
  }
  next.defaultRamMb = Math.min(65536, Math.max(1024, Math.round(next.defaultRamMb)))
  next.language = oneOf(next.language, ['auto', 'es', 'en'], 'auto')
  next.buttonStyle = oneOf(next.buttonStyle, ['rounded', 'pill', 'square'], 'rounded')
  next.closeOnLaunch = oneOf(next.closeOnLaunch, ['keep', 'minimize', 'hide'], 'keep')
  next.closeAction = oneOf(next.closeAction, ['exit', 'tray'], 'exit')
  next.accent = oneOf(next.accent, ['blue', 'violet', 'green', 'orange', 'pink', 'red'], 'blue')
  next.gamePriority = oneOf(next.gamePriority, ['normal', 'above', 'high'], 'above')
  next.autoBackup = oneOf(next.autoBackup, ['off', 'before-launch', 'after-close'], 'off')
  next.updateChannel = oneOf(next.updateChannel, ['stable', 'beta'], 'stable')
  next.autoBackupKeep = Math.min(50, Math.max(1, Math.round(next.autoBackupKeep)))
  next.jvmArgs = next.jvmArgs.slice(0, 2000); next.javaPath = next.javaPath.slice(0, 500)
  // Solo un ejecutable de Java local puede usarse para lanzar el juego
  if (next.javaPath && (!/(^|[\\/])javaw?(\.exe)?$/i.test(next.javaPath) || next.javaPath.startsWith('\\\\'))) next.javaPath = cur.javaPath
  writeSecure(file(), next)
  return (cache = next)
}
