import type * as T from './types'

export interface IpcMap {
  'app:info': { args: []; ret: T.AppInfo }
  'app:openExternal': { args: [url: string]; ret: void }
  'app:openPath': { args: [kind: 'root' | 'logs' | 'instance', id?: string]; ret: void }
  'win:minimize': { args: []; ret: void }
  'win:toggleMaximize': { args: []; ret: void }
  'win:close': { args: []; ret: void }
  'settings:get': { args: []; ret: T.Settings }
  'settings:set': { args: [patch: Partial<T.Settings>]; ret: T.Settings }
  'accounts:list': { args: []; ret: T.Account[] }
  'accounts:login': { args: []; ret: T.Account }
  'accounts:select': { args: [id: string]; ret: void }
  'accounts:remove': { args: [id: string]; ret: void }
  'accounts:revoke': { args: [id: string]; ret: void }
  'skins:texture': { args: [url: string]; ret: string }
  'profile:get': { args: []; ret: T.ProfileInfo }
  'skins:library': { args: []; ret: T.LibSkin[] }
  'skins:import': { args: [path?: string]; ret: T.LibSkin | null }
  'skins:fromPlayer': { args: [name: string]; ret: T.LibSkin }
  'skins:saveCurrent': { args: []; ret: T.LibSkin }
  'skins:update': { args: [id: string, patch: { name?: string; variant?: 'classic' | 'slim' }]; ret: void }
  'skins:reset': { args: []; ret: void }
  'skins:data': { args: [id: string]; ret: string }
  'skins:delete': { args: [id: string]; ret: void }
  'skins:apply': { args: [id: string, variant: 'classic' | 'slim']; ret: void }
  'skins:cape': { args: [capeId: string | null]; ret: void }
  'versions:list': { args: []; ret: T.McVersion[] }
  'loaders:versions': { args: [loader: T.Loader, mc: string]; ret: string[] }
  'instances:list': { args: []; ret: T.Instance[] }
  'instances:create': { args: [input: T.CreateInstanceInput]; ret: T.Instance }
  'instances:update': { args: [id: string, patch: T.InstancePatch]; ret: T.Instance }
  'instances:delete': { args: [id: string]; ret: void }
  'instances:duplicate': { args: [id: string]; ret: T.Instance }
  'instances:setBackground': { args: [id: string]; ret: boolean }
  'instances:background': { args: [id: string]; ret: string | null }
  'instances:export': { args: [id: string, embedMods: boolean]; ret: string | null }
  'instances:import': { args: []; ret: T.Instance | null }
  'instances:verify': { args: [id: string]; ret: T.IntegrityIssue[] }
  'instances:repair': { args: [id: string]; ret: T.IntegrityIssue[] }
  'mods:search': { args: [input: T.SearchInput]; ret: { hits: T.ModHit[]; total: number } }
  'mods:install': { args: [input: T.InstallInput]; ret: T.InstalledFile[] }
  'content:add': { args: [id: string, type: T.ContentItem['type'], paths?: string[]]; ret: number }
  'content:list': { args: [id: string]; ret: T.ContentItem[] }
  'content:toggle': { args: [id: string, path: string]; ret: void }
  'content:remove': { args: [id: string, path: string]; ret: void }
  'content:updates': { args: [id: string]; ret: T.ModUpdate[] }
  'content:update': { args: [id: string, path: string]; ret: void }
  'content:issues': { args: [id: string]; ret: T.ContentIssue[] }
  'content:updateAll': { args: [id: string]; ret: number }
  'profiles:list': { args: [id: string]; ret: { active?: string; profiles: T.ModProfile[] } }
  'profiles:save': { args: [id: string, name: string]; ret: void }
  'profiles:apply': { args: [id: string, name: string]; ret: void }
  'profiles:delete': { args: [id: string, name: string]; ret: void }
  'backups:list': { args: [id: string]; ret: T.BackupInfo[] }
  'backups:create': { args: [id: string, scope: T.BackupScope, label: string]; ret: T.BackupInfo }
  'backups:restore': { args: [id: string, backupId: string]; ret: void }
  'backups:delete': { args: [id: string, backupId: string]; ret: void }
  'backups:export': { args: [id: string, backupId: string]; ret: string | null }
  'backups:import': { args: [id: string]; ret: T.BackupInfo | null }
  'logs:app': { args: [minLevel: T.LogEntry['level']]; ret: T.LogEntry[] }
  'news:get': { args: [source: 'minecraft' | 'daily', lang: 'es' | 'en']; ret: T.NewsItem[] }
  'screens:list': { args: [instanceId?: string]; ret: T.ScreenInfo[] }
  'screens:thumb': { args: [id: string, name: string]; ret: string }
  'screens:full': { args: [id: string, name: string]; ret: string }
  'screens:copy': { args: [id: string, name: string]; ret: void }
  'screens:reveal': { args: [id: string, name: string]; ret: void }
  'screens:delete': { args: [id: string, name: string]; ret: void }
  'screens:save': { args: [id: string, name: string]; ret: boolean }
  'instances:sessions': { args: [id: string]; ret: T.SessionInfo[] }
  'instances:log': { args: [id: string]; ret: string }
  'worlds:list': { args: [id: string]; ret: T.WorldInfo[] }
  'worlds:open': { args: [id: string, name: string]; ret: void }
  'worlds:trash': { args: [id: string, name: string]; ret: void }
  'datapacks:list': { args: [id: string]; ret: T.DatapackInfo[] }
  'art:version': { args: [mc: string, size: 'hero' | 'card']; ret: string | null }
  'storage:info': { args: []; ret: T.StorageInfo }
  'storage:clean': { args: []; ret: number }
  'instances:shortcut': { args: [id: string]; ret: string }
  'instances:importPath': { args: [path: string]; ret: T.Instance | null }
  'app:diagnostics': { args: []; ret: string | null }
  'game:launch': { args: [id: string, ignoreIntegrity: boolean]; ret: T.LaunchResult }
  'game:stop': { args: []; ret: void }
  'game:state': { args: []; ret: T.GameState }
  'game:logs': { args: []; ret: string[] }
  'updates:check': { args: []; ret: T.UpdateInfo | null }
  'updates:install': { args: [rollback: boolean]; ret: void }
  'security:log': { args: []; ret: T.SecurityEvent[] }
}
export interface EventMap {
  progress: T.Progress
  'game-log': string
  'game-state': T.GameState
  security: T.SecurityEvent
  'update-available': T.UpdateInfo
  'accounts-changed': null
  'instances-changed': null
}
export const EVENT_CHANNELS = ['progress', 'game-log', 'game-state', 'security', 'update-available', 'accounts-changed', 'instances-changed'] as const
