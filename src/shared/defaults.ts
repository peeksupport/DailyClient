import type { Settings } from './types'
import { DEFAULT_JVM_ARGS } from './constants'

/** Valores por defecto de los ajustes (también los usa la interfaz para el botón «restablecer»). */
export const DEFAULT_SETTINGS: Settings = {
  language: 'auto', buttonStyle: 'rounded', onboarded: false, animations: true, closeOnLaunch: 'keep', closeAction: 'exit', startMaximized: false, accent: 'blue', lowResources: false, gamePriority: 'above',
  defaultRamMb: 4096, jvmArgs: DEFAULT_JVM_ARGS, javaPath: '', discordRpc: true, discordClientId: '', telemetry: false, updateChannel: 'stable',
  autoRepair: true, autoBackup: 'off', autoBackupKeep: 5, autoBackupWorlds: true, checkIntegrityOnLaunch: true, showSnapshots: false, msClientId: '', curseforgeKey: ''
}
