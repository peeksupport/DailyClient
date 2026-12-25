export type Loader = 'vanilla' | 'fabric' | 'quilt' | 'forge' | 'neoforge'
export type Provider = 'modrinth' | 'curseforge'
export type ProjectType = 'mod' | 'resourcepack' | 'shader' | 'modpack'
export type UpdateChannel = 'stable' | 'beta'

export interface Instance {
  id: string; name: string; mcVersion: string; loader: Loader; loaderVersion?: string
  ramMb: number; jvmArgs: string; createdAt: number; lastPlayed?: number; playtimeMs: number
  hue: number; hasBackground?: boolean; server?: string
}
export interface CreateInstanceInput { name: string; mcVersion: string; loader: Loader; ramMb?: number; loaderVersion?: string }
export interface InstancePatch { name?: string; ramMb?: number; jvmArgs?: string; server?: string }
export interface McVersion { id: string; type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'; releaseTime: string }

export interface Account { id: string; name: string; skinUrl?: string; active: boolean; lastLogin: number }
export interface Settings {
  language: 'auto' | 'es' | 'en'; buttonStyle: 'rounded' | 'pill' | 'square'; onboarded: boolean; animations: boolean; closeOnLaunch: 'keep' | 'minimize' | 'hide'
  closeAction: 'exit' | 'tray'; startMaximized: boolean; accent: 'blue' | 'violet' | 'green' | 'orange' | 'pink' | 'red'; lowResources: boolean; gamePriority: 'normal' | 'above' | 'high'; defaultRamMb: number; jvmArgs: string; javaPath: string
  discordRpc: boolean; discordClientId: string; telemetry: boolean; updateChannel: UpdateChannel
  autoRepair: boolean; autoBackup: 'off' | 'before-launch' | 'after-close'; autoBackupKeep: number; autoBackupWorlds: boolean
  checkIntegrityOnLaunch: boolean; showSnapshots: boolean; msClientId: string; curseforgeKey: string
}
export interface AppInfo {
  version: string; versionLabel: string; platform: string; packaged: boolean; dataDir: string
  electron: string; elevated: boolean; portable: boolean; os: string; cpu: string; recommendedRamMb: number; updatesSigned: boolean; secureStorage: boolean; updatesConfigured: boolean; totalMemMb: number
}

export interface ModHit {
  provider: Provider; id: string; slug: string; title: string; description: string
  author: string; downloads: number; iconUrl?: string; projectType: ProjectType; categories?: string[]
}
export interface SearchInput { provider: Provider; query: string; type: ProjectType; mcVersion?: string; loader?: Loader; offset: number; category?: string }
export interface InstallMeta { title?: string; author?: string; description?: string; iconUrl?: string; categories?: string[] }
export interface InstallInput { provider: Provider; projectId: string; type: ProjectType; instanceId: string; meta?: InstallMeta }
export interface InstalledFile { path: string; name: string; type: ProjectType; sha256: string; provider?: Provider }

export interface IntegrityIssue { path: string; kind: 'modified' | 'missing' | 'unknown' | 'tampered' | 'suspicious'; detail?: string }
export type LaunchResult = { ok: true } | { ok: false; issues: IntegrityIssue[] }
export interface GameState { status: 'idle' | 'preparing' | 'running'; instanceId?: string; startedAt?: number; pid?: number }
export interface Progress { id: string; label: string; current: number; total: number; done?: boolean }
export interface SecurityEvent { ts: number; level: 'info' | 'warn' | 'critical'; code: string; message: string }

export interface LibSkin { id: string; name: string; variant: 'classic' | 'slim'; addedAt: number }
export interface ProfileInfo {
  id: string; name: string
  skins: { id: string; url: string; variant: string; state: string }[]
  capes: { id: string; url: string; alias: string; state: string }[]
}
export interface UpdateInfo { version: string; notes: string; size: number; channel: UpdateChannel; hasPrevious: boolean; newer: boolean; signed: boolean }

export interface ContentItem {
  path: string; name: string; type: Exclude<ProjectType, 'modpack'>; enabled: boolean; size: number
  tracked: boolean; title?: string; provider?: Provider; projectId?: string
  version?: string; author?: string; description?: string; icon?: string; categories?: string[]; modId?: string
}
export interface ContentIssue { level: 'warn' | 'error'; path: string; message: string }
export interface ModProfile { name: string; enabled: string[] }
export interface BackupScope { worlds: boolean; mods: boolean; config: boolean; resourcepacks: boolean }
export interface BackupInfo { id: string; label: string; createdAt: number; size: number; sha256: string; auto: boolean; scope: BackupScope; worlds: number; files: number; mcVersion: string; loader: Loader }
export interface LogEntry { ts: number; level: 'debug' | 'info' | 'warn' | 'error'; src: string; message: string }
export interface ModUpdate { path: string; title: string; latest: string }

export interface NewsItem { id: string; title: string; summary?: string; image?: string; url: string; date: number; category: string; source: 'minecraft' | 'daily' }
export interface ScreenInfo { instanceId: string; instanceName: string; name: string; mtime: number; size: number }
export interface StorageInfo { instances: number; game: number; java: number; backups: number; cache: number }
export interface SessionInfo { s: number; e: number }
export interface WorldInfo { name: string; size: number; mtime: number; icon?: string }
export interface DatapackInfo { world: string; name: string; size: number }
