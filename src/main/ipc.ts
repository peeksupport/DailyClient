import { BrowserWindow, ipcMain } from 'electron'
import type { IpcMap, EventMap } from '@shared/ipc'
import { securityLog } from './logger'

let trustedBase = ''
export const setTrustedBase = (b: string) => { trustedBase = b }

export function handle<K extends keyof IpcMap>(
  ch: K, fn: (...a: IpcMap[K]['args']) => Promise<IpcMap[K]['ret']> | IpcMap[K]['ret']
): void {
  ipcMain.handle(ch, async (e, ...args) => {
    const url = e.senderFrame?.url ?? ''
    if (!trustedBase || !url.startsWith(trustedBase)) {
      securityLog('critical', 'IPC_UNTRUSTED', `IPC rechazado desde origen no confiable (${ch})`)
      throw new Error('Remitente no autorizado')
    }
    return await fn(...(args as IpcMap[K]['args']))
  })
}
export function broadcast<K extends keyof EventMap>(ch: K, payload: EventMap[K]): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, payload)
}
