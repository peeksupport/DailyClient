import { app, BrowserWindow, safeStorage, shell } from 'electron'
import { mkdirSync } from 'fs'
import os from 'os'
import { versionLabel } from '@shared/constants'
import { handle } from './ipc'
import { P, assertId, gameDir } from './paths'
import { getSettings, recommendedRam, setSettings } from './settings'
import * as acc from './accounts'
import * as skins from './skins'
import * as inst from './instances'
import { listVersions, loaderVersions } from './versions'
import { exportInstance, importInstance } from './exchange'
import { repairInstance, verifyInstance } from './integrity'
import { searchProjects } from './mods/providers'
import { installProject } from './mods/install'
import { addFiles } from './mods/local'
import { getLogs, getState, isRunning, launch, stop } from './launcher'
import { withLock } from './oplock'
import * as bk from './backups'
import { analyzeContent, applyProfile, deleteProfile, listProfiles, saveProfile, updateAllMods } from './mods/manage'
import { applyModUpdate, checkModUpdates, listContent, removeContent, toggleContent } from './mods/manage'
import { exportDiagnostics } from './diagnostics'
import { versionArt } from './art'
import { cleanCache, storageInfo } from './storage'
import { getNews } from './news'
import * as worlds from './worlds'
import * as shots from './screenshots'
import { checkUpdates, installUpdate, updatesConfigured, updatesSigned } from './updater'
import { isElevated } from './guard'
import { recentApp, recentSecurity } from './logger'
import { syncRpc } from './rpc'

export function registerHandlers(getWin: () => BrowserWindow | null): void {
  handle('app:info', async () => ({
    version: app.getVersion(), versionLabel: versionLabel(app.getVersion()), portable: !!process.env.PORTABLE_EXECUTABLE_DIR, platform: process.platform, packaged: app.isPackaged,
    dataDir: P.root, electron: process.versions.electron, elevated: await isElevated(),
    secureStorage: safeStorage.isEncryptionAvailable(), updatesConfigured: updatesConfigured(), updatesSigned: updatesSigned(), os: `${os.type()} ${os.release()}`, cpu: os.cpus()[0]?.model.replace(/\s+/g, ' ').trim() ?? '', recommendedRamMb: recommendedRam(), totalMemMb: Math.floor(os.totalmem() / 1048576)
  }))
  handle('app:openExternal', async (url) => {
    const u = new URL(url)
    if (u.protocol !== 'https:' || u.username || u.password) throw new Error('Solo se permiten enlaces HTTPS')
    await shell.openExternal(u.href)
  })
  handle('app:openPath', async (kind, id) => {
    const p = kind === 'root' ? P.root : kind === 'logs' ? P.logs : gameDir(assertId(id))
    mkdirSync(p, { recursive: true }); await shell.openPath(p)
  })
  handle('win:minimize', () => { getWin()?.minimize() })
  handle('win:toggleMaximize', () => { const w = getWin(); if (w) w.isMaximized() ? w.unmaximize() : w.maximize() })
  handle('win:close', () => { getWin()?.close() })

  handle('settings:get', () => getSettings())
  handle('settings:set', async (p) => { const s = setSettings(p); await syncRpc(); return s })

  handle('accounts:list', () => acc.listAccounts())
  handle('accounts:login', () => acc.login())
  handle('accounts:select', (id) => acc.select(id))
  handle('accounts:remove', (id) => acc.remove(id))
  handle('accounts:revoke', (id) => acc.revoke(id))

  handle('skins:texture', (url) => skins.textureData(url))
  handle('profile:get', () => skins.getProfile())
  handle('skins:library', () => skins.listSkins())
  handle('skins:import', (path) => skins.importSkin(path))
  handle('skins:fromPlayer', (name) => skins.skinFromPlayer(String(name)))
  handle('skins:saveCurrent', () => skins.saveCurrentSkin())
  handle('skins:update', (id, patch) => skins.updateSkin(id, patch))
  handle('skins:reset', () => skins.resetSkin())
  handle('skins:data', (id) => skins.skinData(id))
  handle('skins:delete', (id) => skins.deleteSkin(id))
  handle('skins:apply', (id, v) => skins.applySkin(id, v === 'slim' ? 'slim' : 'classic'))
  handle('skins:cape', (id) => skins.setCape(id))

  handle('versions:list', () => listVersions())
  handle('loaders:versions', (l, mc) => loaderVersions(l, mc))
  handle('instances:list', () => inst.listInstances())
  handle('instances:create', (i) => inst.createInstance(i, i.loaderVersion && /^[\w.\-+]{1,40}$/.test(i.loaderVersion) ? { loaderVersion: i.loaderVersion } : {}))
  handle('instances:update', (id, p) => inst.updateInstance(id, p))
  handle('instances:delete', (id) => inst.deleteInstance(id))
  handle('instances:duplicate', (id) => inst.duplicateInstance(id))
  handle('instances:setBackground', (id) => inst.setBackground(id))
  handle('instances:background', (id) => inst.getBackground(assertId(id)))
  handle('instances:export', (id, e) => exportInstance(id, e))
  handle('instances:import', () => importInstance())
  handle('instances:verify', (id) => verifyInstance(assertId(id)))
  handle('instances:repair', (id) => withLock(`inst:${assertId(id)}`, () => repairInstance(id)))

  handle('mods:search', (i) => searchProjects(i))
  const L = (id: string) => `inst:${assertId(id)}`
  const idle = (id: string) => { if (isRunning(assertId(id))) throw new Error('Cierra Minecraft antes de hacer esto') }
  handle('mods:install', (i) => withLock(L(i.instanceId), () => installProject(i)))
  handle('content:add', (id, t, paths) => withLock(L(id), () => addFiles(id, t === 'shader' || t === 'resourcepack' ? t : 'mod', paths)))
  handle('content:list', (id) => listContent(assertId(id)))
  handle('content:toggle', (id, p) => withLock(L(id), async () => toggleContent(id, p)))
  handle('content:remove', (id, p) => withLock(L(id), async () => removeContent(id, p)))
  handle('content:updates', (id) => checkModUpdates(assertId(id)))
  handle('content:update', (id, p) => withLock(L(id), () => applyModUpdate(id, p)))
  handle('content:updateAll', (id) => withLock(L(id), () => updateAllMods(id)))
  handle('content:issues', (id) => analyzeContent(assertId(id)))
  handle('profiles:list', (id) => listProfiles(assertId(id)))
  handle('profiles:save', (id, n) => saveProfile(assertId(id), n))
  handle('profiles:apply', (id, n) => withLock(L(id), async () => { idle(id); applyProfile(id, n) }))
  handle('profiles:delete', (id, n) => deleteProfile(assertId(id), n))
  handle('backups:list', (id) => bk.listBackups(assertId(id)))
  handle('backups:create', (id, s, l) => withLock(L(id), async () => { idle(id); return bk.createBackup(id, s, l) }))
  handle('backups:restore', (id, b) => withLock(L(id), async () => { idle(id); await bk.restoreBackup(id, b) }))
  handle('backups:delete', (id, b) => bk.deleteBackup(assertId(id), b))
  handle('backups:export', (id, b) => bk.exportBackup(assertId(id), b))
  handle('backups:import', (id) => bk.importBackup(assertId(id)))
  handle('art:version', (mc, s) => (/^[\w.\-+]{1,40}$/.test(mc) ? versionArt(mc, s === 'card' ? 'card' : 'hero') : null))
  handle('storage:info', () => storageInfo())
  handle('storage:clean', () => cleanCache())
  handle('instances:shortcut', (id) => inst.createShortcut(assertId(id)))
  handle('instances:importPath', (p) => importInstance(String(p)))
  handle('instances:sessions', (id) => inst.getSessions(assertId(id)))
  handle('instances:log', (id) => inst.readInstanceLog(assertId(id)))
  handle('worlds:list', (id) => worlds.listWorlds(assertId(id)))
  handle('worlds:open', (id, n) => worlds.openWorld(assertId(id), n))
  handle('worlds:trash', (id, n) => worlds.trashWorld(assertId(id), n))
  handle('datapacks:list', (id) => worlds.listDatapacks(assertId(id)))
  handle('news:get', (s, l) => getNews(s === 'daily' ? 'daily' : 'minecraft', l === 'en' ? 'en' : 'es'))
  handle('screens:list', (id) => shots.listScreens(id ? assertId(id) : undefined))
  handle('screens:thumb', (id, n) => shots.thumb(assertId(id), n))
  handle('screens:full', (id, n) => shots.full(assertId(id), n))
  handle('screens:copy', (id, n) => shots.copyShot(assertId(id), n))
  handle('screens:reveal', (id, n) => shots.revealShot(assertId(id), n))
  handle('screens:delete', (id, n) => shots.trashShot(assertId(id), n))
  handle('screens:save', (id, n) => shots.saveShot(assertId(id), n))
  handle('logs:app', (lv) => recentApp(lv))
  handle('app:diagnostics', () => exportDiagnostics())
  handle('game:launch', (id, ign) => launch(assertId(id), !!ign))
  handle('game:stop', () => stop())
  handle('game:state', () => getState())
  handle('game:logs', () => getLogs())
  handle('updates:check', () => checkUpdates())
  handle('updates:install', (rb) => installUpdate(!!rb))
  handle('security:log', () => recentSecurity())
}
