import { app, BrowserWindow, Menu, screen, session, shell, Tray } from 'electron'
import { createPublicKey, X509Certificate } from 'crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'fs'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { PINNED_SPKI } from '@shared/constants'
import { assertId, ensureDirs, P } from './paths'
import { bus, log, securityLog } from './logger'
import { broadcast, setTrustedBase } from './ipc'
import { registerHandlers } from './handlers'
import { startupGuard } from './guard'
import { shutdownRpc, syncRpc } from './rpc'
import { checkPendingUpdate, checkUpdates, updatesConfigured } from './updater'
import { getSettings } from './settings'
import { launch } from './launcher'

app.enableSandbox()
process.on('uncaughtException', (e) => log('error', 'main', `Excepción no controlada: ${e.stack ?? e.message}`))
process.on('unhandledRejection', (e) => log('error', 'main', `Promesa rechazada: ${(e as Error)?.stack ?? e}`))
let win: BrowserWindow | null = null; let tray: Tray | null = null; let quitting = false
const isEn = () => { const l = getSettings().language; return l === 'en' || (l === 'auto' && !app.getLocale().toLowerCase().startsWith('es')) }

/** Al arrancar: borra temporales de descargas interrumpidas y carpetas de instancias creadas a medias. */
function cleanupOnStart(): void {
  try { rmSync(P.tmp, { recursive: true, force: true }); mkdirSync(P.tmp, { recursive: true }) } catch { /* noop */ }
  try {
    for (const d of readdirSync(P.instances)) {
      const dir = join(P.instances, d)
      if (!existsSync(join(dir, 'instance.json')) && Date.now() - statSync(dir).mtimeMs > 60_000) { rmSync(dir, { recursive: true, force: true }); log('warn', 'cleanup', `Instancia incompleta eliminada: ${d}`) }
      else for (const t of ['.restore-tmp', '.restore-old']) rmSync(join(dir, t), { recursive: true, force: true })
    }
  } catch { /* noop */ }
}
function spki(pem: string): string {
  return createPublicKey(new X509Certificate(pem).publicKey.export({ type: 'spki', format: 'pem' })).export({ type: 'spki', format: 'der' }).toString('base64')
}
function setupSession(): void {
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((_w, _p, cb) => cb(false))
  // Certificate pinning por host (vacío por defecto = validación estándar de Chromium, TLS 1.2+).
  ses.setCertificateVerifyProc((req, cb) => {
    const pins = PINNED_SPKI[req.hostname]
    if (!pins) return cb(-3)
    if (req.verificationResult !== 'net::OK') return cb(-2)
    try { for (let c: any = req.certificate; c; c = c.issuerCert) if (pins.includes(spki(c.data))) return cb(0) } catch { /* cae a rechazo */ }
    securityLog('critical', 'PIN_MISMATCH', `Certificate pinning falló para ${req.hostname} (posible MITM)`)
    cb(-2)
  })
}
interface WinState { x?: number; y?: number; width?: number; height?: number; maximized?: boolean }
const stateFile = () => join(P.config, 'window.json')
function loadState(): WinState {
  try {
    const s: WinState = JSON.parse(readFileSync(stateFile(), 'utf8'))
    const ok = s.x !== undefined && s.y !== undefined && screen.getAllDisplays().some((d) => s.x! >= d.bounds.x - 50 && s.x! < d.bounds.x + d.bounds.width - 100 && s.y! >= d.bounds.y - 10 && s.y! < d.bounds.y + d.bounds.height - 100)
    return ok ? s : { width: s.width, height: s.height }
  } catch { return {} }
}
const showWin = () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus() }
async function createTray(): Promise<void> {
  try {
    tray = new Tray(await app.getFileIcon(process.execPath, { size: 'small' })); tray.setToolTip('DailyClient')
    tray.setContextMenu(Menu.buildFromTemplate([{ label: isEn() ? 'Open DailyClient' : 'Abrir DailyClient', click: showWin }, { type: 'separator' }, { label: isEn() ? 'Quit' : 'Salir', click: () => { quitting = true; app.quit() } }]))
    tray.on('click', showWin)
  } catch (e) { log('warn', 'tray', (e as Error).message) }
}
function createWindow(): void {
  const st = loadState()
  win = new BrowserWindow({
    x: st.x, y: st.y, width: st.width ?? 1120, height: st.height ?? 700,
    minWidth: 980, minHeight: 640, frame: false, show: false, backgroundColor: '#0a0e13',
    icon: join(__dirname, '../../resources/icon.png'), title: 'DailyClient',
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false, devTools: !app.isPackaged }
  })
  const dev = process.env['ELECTRON_RENDERER_URL']
  const index = join(__dirname, '../renderer/index.html')
  setTrustedBase(!app.isPackaged && dev ? dev : pathToFileURL(index).href)
  if (st.maximized || getSettings().startMaximized) win.maximize()
  win.on('close', (e) => {
    try { if (win) writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() })) } catch { /* noop */ }
    if (!quitting && getSettings().closeAction === 'tray') { e.preventDefault(); win?.hide() } // segundo plano: bandeja del sistema
  })
  win.once('ready-to-show', () => win?.show())
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  win.webContents.setWindowOpenHandler(({ url }) => { try { const u = new URL(url); if (u.protocol === 'https:' && !u.username && !u.password) void shell.openExternal(u.href) } catch { /* enlace no válido */ } return { action: 'deny' } })
  if (!app.isPackaged && dev) void win.loadURL(dev); else void win.loadFile(index)
}
/** `DailyClient.exe --launch=<id>` (acceso directo del escritorio) lanza esa instancia directamente. */
function launchFromArgs(argv: string[]): void {
  const id = argv.find((a) => a.startsWith('--launch='))?.slice(9)
  if (!id) return
  try { assertId(id) } catch { return }
  setTimeout(() => launch(id, false).catch((e) => securityLog('warn', 'LAUNCH_ARG', (e as Error).message)), 1500)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_e, argv) => { showWin(); launchFromArgs(argv) })
  app.on('before-quit', () => { quitting = true })
  app.whenReady().then(() => {
    ensureDirs(); cleanupOnStart(); startupGuard(); setupSession(); Menu.setApplicationMenu(null)
    bus.on('security', (e) => broadcast('security', e))
    registerHandlers(() => win)
    createWindow()
    // Lo no esencial se inicia después de mostrar la ventana (arranque más rápido)
    setTimeout(() => { void createTray(); void syncRpc() }, 1200)
    setTimeout(checkPendingUpdate, 4000)
    if (updatesConfigured()) {
      const chk = () => checkUpdates().then((u) => u?.newer && broadcast('update-available', u)).catch((e) => log('warn', 'updater', e.message))
      setTimeout(chk, 8000); setInterval(chk, 6 * 3600_000)
    }
    launchFromArgs(process.argv)
    securityLog('info', 'APP_START', `DailyClient ${app.getVersion()} iniciado`)
  })
  app.on('window-all-closed', () => { void shutdownRpc(); app.quit() })
}
