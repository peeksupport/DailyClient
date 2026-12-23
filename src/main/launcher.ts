import { Client } from 'minecraft-launcher-core'
import { BrowserWindow } from 'electron'
import os from 'os'
import type { GameState, LaunchResult } from '@shared/types'
import { P, gameDir } from './paths'
import { addSession, getInstance, patchInternal } from './instances'
import { getSettings } from './settings'
import { getSession } from './accounts'
import { ensureJava } from './java'
import { ensureLoaderProfile, loaderVersions, versionMeta } from './versions'
import { repairInstance, verifyInstance } from './integrity'
import { createBackup } from './backups'
import { broadcast } from './ipc'
import { log, securityLog } from './logger'
import { setPresence } from './rpc'
import { parseJvmArgs } from './jvm'

let state: GameState = { status: 'idle' }
let proc: { kill: () => boolean } | null = null
let stopRequested = false
const logs: string[] = []
export const getState = () => state
export const isRunning = (id: string) => state.status !== 'idle' && state.instanceId === id
const autoScope = () => ({ worlds: getSettings().autoBackupWorlds, mods: true, config: true, resourcepacks: true })
export const getLogs = () => logs
function setState(s: GameState): void { state = s; broadcast('game-state', s) }
let secrets: string[] = []
/** Nunca mostrar ni guardar el token de acceso, aunque el launcher lo imprima en sus argumentos. */
const redact = (l: string) => secrets.reduce((s, x) => s.split(x).join('***'), l).replace(/(--accessToken\s+)\S+/g, '$1***')
const pushLog = (l: string) => { const s = redact(l); logs.push(s); if (logs.length > 800) logs.shift(); broadcast('game-log', s) }
const showWindows = () => BrowserWindow.getAllWindows().forEach((w) => { if (w.isMinimized()) w.restore(); w.show(); w.focus() })

export async function launch(instanceId: string, ignoreIntegrity: boolean): Promise<LaunchResult> {
  if (state.status !== 'idle') throw new Error('Ya hay una instancia en ejecución')
  const inst = getInstance(instanceId), st = getSettings()
  setState({ status: 'preparing', instanceId })
  try {
    const session = await getSession()
    secrets = [session.accessToken]
    // La versión (local y verificada) y Java se preparan EN PARALELO con la comprobación de integridad
    const meta = await versionMeta(inst.mcVersion)
    const javaP = st.javaPath ? Promise.resolve(st.javaPath) : ensureJava(meta.javaVersion?.majorVersion ?? 8)
    javaP.catch(() => undefined)
    if (st.checkIntegrityOnLaunch && !ignoreIntegrity) {
      let issues = (await verifyInstance(instanceId)).filter((i) => i.kind !== 'unknown')
      // Reparación automática: archivos perdidos o modificados se re-descargan y verifican sin molestar al usuario
      if (issues.length && st.autoRepair && issues.every((i) => i.kind === 'missing' || i.kind === 'modified')) {
        broadcast('progress', { id: 'repair', label: 'Reparando archivos dañados…', current: 0, total: 0 })
        try { issues = (await repairInstance(instanceId)).filter((i) => i.kind !== 'unknown') } catch (e) { log('error', 'repair', (e as Error).message) }
        broadcast('progress', { id: 'repair', label: 'Reparación terminada', current: 1, total: 1, done: true })
      }
      if (issues.length) { setState({ status: 'idle' }); return { ok: false, issues } }
    }
    if (st.autoBackup === 'before-launch') { try { await createBackup(instanceId, autoScope(), 'Automática (antes de jugar)', true) } catch (e) { log('warn', 'backup', (e as Error).message) } }
    // Se fija la versión del loader la primera vez: los siguientes arranques no necesitan red
    if (inst.loader !== 'vanilla' && !inst.loaderVersion) {
      const lv = (await loaderVersions(inst.loader, inst.mcVersion))[0]
      if (lv) { patchInternal(instanceId, { loaderVersion: lv }); inst.loaderVersion = lv }
    }
    const javaPath = await javaP
    const custom = await ensureLoaderProfile(inst, javaPath)
    const jvm = parseJvmArgs(inst.jvmArgs || st.jvmArgs)
    logs.length = 0; stopRequested = false
    const client = new Client()
    client.on('debug', (l: string) => pushLog(`[launcher] ${l}`))
    client.on('data', (l: string) => pushLog(String(l).trimEnd()))
    client.on('progress', (p: any) => broadcast('progress', { id: 'launch', label: `Descargando ${p.type}`, current: p.task, total: p.total }))
    client.on('close', (code: number) => {
      const started = state.startedAt ?? Date.now()
      patchInternal(instanceId, { lastPlayed: Date.now(), playtimeMs: inst.playtimeMs + (Date.now() - started) }); addSession(instanceId, started, Date.now())
      proc = null; setState({ status: 'idle' }); setPresence({ kind: 'idle' })
      if (getSettings().autoBackup === 'after-close') void createBackup(instanceId, autoScope(), 'Automática (al cerrar)', true).catch((e) => log('warn', 'backup', (e as Error).message))
      showWindows()
      if (code !== 0 && !stopRequested) securityLog('warn', 'GAME_EXIT', `Minecraft se cerró de forma inesperada (código ${code}). Revisa la consola del juego o la carpeta crash-reports.`)
    })
    const p = await client.launch({
      authorization: { access_token: session.accessToken, client_token: session.uuid, uuid: session.uuid, name: session.name, user_properties: '{}', meta: { type: 'msa', demo: false } } as any,
      root: P.game, javaPath,
      version: { number: inst.mcVersion, type: meta.type ?? 'release', ...(custom ? { custom } : {}) },
      memory: { max: `${inst.ramMb}M`, min: `${Math.min(inst.ramMb, 1024)}M` },
      customArgs: jvm,
      ...(inst.server ? { server: { host: inst.server.split(':')[0], port: inst.server.split(':')[1] ?? '25565' } } : {}),
      overrides: { gameDirectory: gameDir(instanceId), detached: false, maxSockets: 12 } // más descargas en paralelo
    })
    if (!p) throw new Error('No se pudo iniciar el juego. Revisa el registro de la consola.')
    proc = p
    try { if (p.pid) os.setPriority(p.pid, st.gamePriority === 'high' ? os.constants.priority.PRIORITY_HIGH : st.gamePriority === 'above' ? os.constants.priority.PRIORITY_ABOVE_NORMAL : os.constants.priority.PRIORITY_NORMAL) } catch { /* sin permisos: se ignora */ }
    const since = Date.now()
    setState({ status: 'running', instanceId, startedAt: since, pid: p.pid })
    setPresence({ kind: 'playing', name: inst.name, detail: `${inst.mcVersion}${inst.loader !== 'vanilla' ? ' · ' + inst.loader : ''}`, since })
    broadcast('progress', { id: 'launch', label: 'En juego', current: 1, total: 1, done: true })
    // Menos recursos mientras juegas: la ventana del launcher se minimiza u oculta
    BrowserWindow.getAllWindows().forEach((w) => { if (st.closeOnLaunch === 'hide') w.hide(); else if (st.closeOnLaunch === 'minimize') w.minimize() })
    return { ok: true }
  } catch (e) {
    setState({ status: 'idle' }); throw e
  }
}
export function stop(): void { stopRequested = true; proc?.kill() }
