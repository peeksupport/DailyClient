import type { IpcMap, EventMap } from '@shared/ipc'

const raw = (window as unknown as { daily: { invoke: (c: string, ...a: unknown[]) => Promise<unknown>; on: (c: string, cb: (p: unknown) => void) => () => void; pathOf: (f: File) => string } }).daily

export const invoke = <K extends keyof IpcMap>(ch: K, ...args: IpcMap[K]['args']): Promise<IpcMap[K]['ret']> =>
  raw.invoke(ch, ...args) as Promise<IpcMap[K]['ret']>
export const on = <K extends keyof EventMap>(ch: K, cb: (p: EventMap[K]) => void): (() => void) =>
  raw.on(ch, cb as (p: unknown) => void)
export const pathOf = (f: File): string => raw.pathOf(f)
/** Limpia el prefijo "Error invoking remote method…" de los errores IPC. */
export const errMsg = (e: unknown): string =>
  String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
