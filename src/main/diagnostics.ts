import { app, BrowserWindow, dialog } from 'electron'
import { writeFileSync } from 'fs'
import os from 'os'
import { listInstances } from './instances'
import { recentSecurity } from './logger'
import { getLogs } from './launcher'

/** Informe para soporte: sin tokens (el log del juego ya va redactado) y con el nombre de usuario de Windows ocultado. */
export async function exportDiagnostics(): Promise<string | null> {
  const r = await dialog.showSaveDialog(BrowserWindow.getFocusedWindow()!, { title: 'Guardar informe de diagnóstico', defaultPath: 'DailyClient-diagnostico.txt', filters: [{ name: 'Texto', extensions: ['txt'] }] })
  if (r.canceled || !r.filePath) return null
  const lines = [
    `DailyClient ${app.getVersion()} · Electron ${process.versions.electron} · ${os.platform()} ${os.release()} · RAM ${Math.round(os.totalmem() / 1048576)} MB`,
    `Instancias: ${listInstances().map((i) => `${i.mcVersion}/${i.loader}`).join(', ') || 'ninguna'}`, '',
    '== Seguridad (últimos 100) ==', ...recentSecurity(100).map((e) => `${new Date(e.ts).toISOString()} [${e.level}] ${e.code} ${e.message}`), '',
    '== Consola del juego (últimas 200 líneas) ==', ...getLogs().slice(-200)
  ]
  writeFileSync(r.filePath, lines.join('\n').split(os.userInfo().username).join('<usuario>'))
  return r.filePath
}
