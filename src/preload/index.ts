import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { EVENT_CHANNELS } from '@shared/ipc'

// Superficie mínima y validada expuesta al renderer (contextIsolation + sandbox).
contextBridge.exposeInMainWorld('daily', {
  pathOf: (f: File) => webUtils.getPathForFile(f),
  invoke: (channel: string, ...args: unknown[]) => {
    if (!/^[a-z]+:[a-zA-Z]+$/.test(channel)) throw new Error('Canal inválido')
    return ipcRenderer.invoke(channel, ...args)
  },
  on: (channel: string, cb: (payload: unknown) => void) => {
    if (!(EVENT_CHANNELS as readonly string[]).includes(channel)) throw new Error('Evento inválido')
    const listener = (_: unknown, payload: unknown) => cb(payload)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
})
