import { app, net } from 'electron'
import { createWriteStream, mkdirSync, renameSync, rmSync } from 'fs'
import { createHash } from 'crypto'
import { dirname } from 'path'
import { Readable, Transform } from 'stream'
import { pipeline } from 'stream/promises'
import { hostAllowed } from '@shared/constants'
import { log, securityLog } from './logger'

export class HttpError extends Error { constructor(public status: number, msg: string) { super(msg) } }

function guard(url: string): void {
  if (!hostAllowed(url)) {
    let h = 'desconocido'; try { h = new URL(url).hostname } catch { /* noop */ }
    securityLog('critical', 'HOST_BLOCKED', `Conexión bloqueada (no HTTPS o dominio no oficial): ${h}`)
    throw new Error('Destino de red no permitido')
  }
}
export interface ReqInit { method?: string; headers?: Record<string, string>; body?: string | Buffer; timeoutMs?: number }

/** Toda la red pasa por la pila de Chromium (TLS 1.2+, pinning, proxy del sistema) y por la lista de dominios permitidos. */
export async function request(url: string, init: ReqInit = {}): Promise<Response> {
  guard(url)
  const res = await net.fetch(url, {
    method: init.method ?? 'GET',
    headers: { 'User-Agent': `DailyClient/${app.getVersion()}`, ...init.headers },
    body: init.body as never, signal: AbortSignal.timeout(init.timeoutMs ?? 30_000), redirect: 'follow'
  })
  if (res.url) guard(res.url) // también el destino final de redirecciones
  return res
}
async function requestRetry(url: string, init: ReqInit): Promise<Response> {
  try { return await request(url, init) } catch (e) {
    if (/no permitido/.test((e as Error).message)) throw e
    log('warn', 'net', `Reintentando ${new URL(url).hostname}: ${(e as Error).message}`)
    await new Promise((r) => setTimeout(r, 800)); return request(url, init)
  }
}
export async function getJson<T = any>(url: string, headers?: Record<string, string>): Promise<T> {
  const res = await requestRetry(url, { headers: { Accept: 'application/json', ...headers } })
  if (!res.ok) throw new HttpError(res.status, `Error HTTP ${res.status} (${new URL(url).hostname})`)
  return (await res.json()) as T
}
export async function postJson<T = any>(url: string, body: unknown, headers?: Record<string, string>): Promise<T> {
  const res = await request(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers } })
  if (!res.ok) throw new HttpError(res.status, `Error HTTP ${res.status} (${new URL(url).hostname})`)
  return (await res.json()) as T
}

class HashError extends Error {}
export interface DownloadOpts { headers?: Record<string, string>; sha256?: string; sha1?: string; sha512?: string; maxBytes?: number; onProgress?: (done: number, total: number) => void }
/** Descarga a disco con verificación de hash. Si no coincide, se descarta y se registra. */
/** Descarga con hasta 3 intentos (no se reintenta un hash incorrecto: eso indica manipulación). */
export async function download(url: string, dest: string, o: DownloadOpts = {}): Promise<{ sha256: string; size: number }> {
  let last: unknown
  for (let i = 0; i < 3; i++) {
    try { return await downloadOnce(url, dest, o) } catch (e) {
      last = e
      if (e instanceof HashError || (e instanceof HttpError && e.status >= 400 && e.status < 500) || /no permitido|demasiado grande/.test((e as Error).message)) throw e
      log('warn', 'net', `Descarga fallida (${i + 1}/3): ${(e as Error).message}`)
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)))
    }
  }
  throw last
}
async function downloadOnce(url: string, dest: string, o: DownloadOpts): Promise<{ sha256: string; size: number }> {
  const res = await request(url, { timeoutMs: 900_000, headers: o.headers })
  if (!res.ok || !res.body) throw new HttpError(res.status, `Descarga fallida (HTTP ${res.status})`)
  const total = Number(res.headers.get('content-length') ?? 0)
  const max = o.maxBytes ?? 2 * 1024 ** 3
  if (total > max) throw new Error('Archivo demasiado grande')
  mkdirSync(dirname(dest), { recursive: true })
  const tmp = dest + '.part'
  const h256 = createHash('sha256'), h1 = o.sha1 ? createHash('sha1') : null, h512 = o.sha512 ? createHash('sha512') : null
  let size = 0
  const t = new Transform({
    transform(chunk: Buffer, _e, cb) {
      size += chunk.length
      if (size > max) return cb(new Error('Archivo demasiado grande'))
      h256.update(chunk); h1?.update(chunk); h512?.update(chunk); o.onProgress?.(size, total)
      cb(null, chunk)
    }
  })
  try { await pipeline(Readable.fromWeb(res.body as never), t, createWriteStream(tmp)) }
  catch (e) { rmSync(tmp, { force: true }); throw e }
  if (total && size !== total && !res.headers.get('content-encoding')) { rmSync(tmp, { force: true }); throw new Error('Descarga incompleta') }
  const sha256 = h256.digest('hex')
  const bad = (o.sha256 && sha256 !== o.sha256.toLowerCase()) || (h1 && h1.digest('hex') !== o.sha1!.toLowerCase()) || (h512 && h512.digest('hex') !== o.sha512!.toLowerCase())
  if (bad) {
    rmSync(tmp, { force: true })
    securityLog('critical', 'HASH_MISMATCH', `Hash inválido, descarga rechazada desde ${new URL(url).hostname}`)
    throw new HashError('La verificación de integridad (hash) falló: descarga rechazada')
  }
  renameSync(tmp, dest)
  return { sha256, size }
}
