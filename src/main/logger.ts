import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'fs'
import { join } from 'path'
import { EventEmitter } from 'events'
import { P } from './paths'
import type { SecurityEvent } from '@shared/types'

export const bus = new EventEmitter()
const file = () => join(P.logs, 'security.log')

/** Registro de seguridad (JSONL, rotación a 2 MB). No registrar nunca tokens ni contraseñas. */
export function securityLog(level: SecurityEvent['level'], code: string, message: string): SecurityEvent {
  const ev: SecurityEvent = { ts: Date.now(), level, code, message }
  try {
    mkdirSync(P.logs, { recursive: true })
    const f = file()
    if (existsSync(f) && statSync(f).size > 2_000_000) renameSync(f, f + '.1')
    appendFileSync(f, JSON.stringify(ev) + '\n')
  } catch { /* el log nunca debe romper la app */ }
  bus.emit('security', ev)
  return ev
}
export function recentSecurity(n = 200): SecurityEvent[] {
  try {
    return readFileSync(file(), 'utf8').trim().split('\n').slice(-n).map((l) => JSON.parse(l) as SecurityEvent).reverse()
  } catch { return [] }
}

import type { LogEntry } from '@shared/types'
const appFile = () => join(P.logs, 'app.log')
const ORDER = { debug: 0, info: 1, warn: 2, error: 3 } as const
const scrub = (s: string) => s.replace(/Bearer\s+[\w.\-]+/gi, 'Bearer ***').replace(/((?:access|refresh)_token|code)=[^&\s]+/gi, '$1=***').slice(0, 2000)
/** Registro general de la aplicación (JSONL, rotación a 2 MB). Los tokens se ocultan automáticamente. */
export function log(level: LogEntry['level'], src: string, message: string): void {
  const e: LogEntry = { ts: Date.now(), level, src, message: scrub(message) }
  try {
    mkdirSync(P.logs, { recursive: true })
    const f = appFile()
    if (existsSync(f) && statSync(f).size > 2_000_000) renameSync(f, f + '.1')
    appendFileSync(f, JSON.stringify(e) + '\n')
  } catch { /* noop */ }
  if (level !== 'debug') console.log(`[${level}] ${src}: ${e.message}`)
}
export function recentApp(min: LogEntry['level'] = 'info', n = 400): LogEntry[] {
  try { return readFileSync(appFile(), 'utf8').trim().split('\n').slice(-3000).map((l) => JSON.parse(l) as LogEntry).filter((e) => ORDER[e.level] >= ORDER[min]).slice(-n).reverse() } catch { return [] }
}
