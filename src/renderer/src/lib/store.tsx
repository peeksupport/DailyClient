import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Account, AppInfo, GameState, Instance, Progress, Settings, UpdateInfo } from '@shared/types'
import { errMsg, invoke, on } from './api'
import { headFromSkin } from './skin'
import { Lang, resolveLang, setLanguage } from './i18n'

export interface Toast { id: number; kind: 'info' | 'success' | 'error' | 'warn'; text: string }
export interface Activity { id: number; ts: number; kind: Toast['kind']; text: string }
interface Store {
  settings: Settings | null; info: AppInfo | null; accounts: Account[]; active?: Account; avatar?: string
  instances: Instance[]; selected?: Instance; select: (id: string) => void
  lang: Lang; update: UpdateInfo | null; setUpdate: (u: UpdateInfo | null) => void
  game: GameState; progress: Progress | null; toasts: Toast[]; activity: Activity[]
  toast: (kind: Toast['kind'], text: string) => void
  patchSettings: (p: Partial<Settings>) => Promise<void>
  login: () => Promise<void>; refreshInstances: () => Promise<void>
}
const Ctx = createContext<Store>(null as unknown as Store)
export const useStore = () => useContext(Ctx)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [avatar, setAvatar] = useState<string>()
  const [instances, setInstances] = useState<Instance[]>([])
  const [selId, setSelId] = useState<string | null>(() => { try { return localStorage.getItem('dc.sel') } catch { return null } })
  const [game, setGame] = useState<GameState>({ status: 'idle' })
  const [progress, setProgress] = useState<Progress | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [activity, setActivity] = useState<Activity[]>([])
  const [update, setUpdate] = useState<UpdateInfo | null>(null)
  const lang = resolveLang(settings?.language ?? (localStorage.getItem('dc.lang') as Lang | null) ?? 'auto')
  useEffect(() => { setLanguage(lang) }, [lang])

  const toast = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, kind, text }]); setActivity((a) => [{ id, ts: Date.now(), kind, text }, ...a].slice(0, 50))
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 8000 : 4000)
  }, [])
  const refreshAccounts = useCallback(async () => setAccounts(await invoke('accounts:list')), [])
  const refreshInstances = useCallback(async () => setInstances(await invoke('instances:list')), [])

  useEffect(() => {
    void (async () => {
      setSettings(await invoke('settings:get')); setInfo(await invoke('app:info'))
      await Promise.all([refreshAccounts(), refreshInstances()]); setGame(await invoke('game:state'))
    })()
    const offs = [
      on('progress', (p) => { setProgress(p.done ? null : p) }),
      on('game-state', setGame), on('update-available', (u) => { setUpdate(u); toast('info', `Nueva versión ${u.version} disponible: Ajustes → Actualizaciones`) }), on('accounts-changed', () => void refreshAccounts()), on('instances-changed', () => void refreshInstances()),
      on('security', (e) => { if (e.level !== 'info') toast(e.level === 'critical' ? 'error' : 'warn', e.message) })
    ]
    return () => offs.forEach((f) => f())
  }, [refreshAccounts, refreshInstances, toast])

  const active = accounts.find((a) => a.active)
  useEffect(() => {
    setAvatar(undefined)
    if (active?.skinUrl) invoke('skins:texture', active.skinUrl).then(headFromSkin).then(setAvatar).catch(() => undefined)
  }, [active?.id, active?.skinUrl])

  const selected = instances.find((i) => i.id === selId) ?? instances[0]
  const value = useMemo<Store>(() => ({
    settings, info, accounts, active, avatar, instances, selected, game, progress, toasts, activity, toast, refreshInstances, lang, update, setUpdate,
    select: (id) => { setSelId(id); try { localStorage.setItem('dc.sel', id) } catch { /* noop */ } },
    patchSettings: async (p) => { try { setSettings(await invoke('settings:set', p)) } catch (e) { toast('error', errMsg(e)) } },
    login: async () => { try { const a = await invoke('accounts:login'); toast('success', `Sesión iniciada como ${a.name}`) } catch (e) { toast('error', errMsg(e)) } }
  }), [settings, info, accounts, active, avatar, instances, selected, game, progress, toasts, activity, toast, refreshInstances, lang, update])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
