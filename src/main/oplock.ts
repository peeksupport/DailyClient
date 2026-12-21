const queues = new Map<string, Promise<unknown>>()
/** Serializa operaciones sobre un mismo recurso (instancia): evita instalaciones solapadas o duplicadas. */
export function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).catch(() => undefined).then(fn)
  queues.set(key, run)
  void run.finally(() => { if (queues.get(key) === run) queues.delete(key) }).catch(() => undefined)
  return run
}
