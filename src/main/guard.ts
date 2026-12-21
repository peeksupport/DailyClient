import { app } from 'electron'
import { execFile } from 'child_process'
import { securityLog } from './logger'

/** Comprobaciones de arranque (modo empaquetado): sin depuradores, sin NODE_OPTIONS, sin ELECTRON_RUN_AS_NODE. */
export function startupGuard(): void {
  if (!app.isPackaged) return
  const bad = process.argv.filter((a) => /^--(inspect|remote-debugging|js-flags)/.test(a))
  const env = ['NODE_OPTIONS', 'ELECTRON_RUN_AS_NODE'].filter((k) => process.env[k])
  if (bad.length || env.length) {
    securityLog('critical', 'ANTI_TAMPER', `Arranque bloqueado: ${[...bad, ...env].join(', ')}`)
    app.exit(1)
  }
}
let elevated: boolean | null = null
export function isElevated(): Promise<boolean> {
  if (elevated !== null || process.platform !== 'win32') return Promise.resolve(elevated ?? false)
  return new Promise((res) => execFile('net', ['session'], { windowsHide: true }, (e) => { elevated = !e; res(elevated) }))
}
