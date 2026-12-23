import { safeStorage } from 'electron'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { securityLog } from './logger'

/** JSON cifrado con DPAPI (Windows) vía safeStorage. Jamás se escribe texto plano como alternativa. */
export function readSecure<T>(file: string, fallback: T): T {
  if (!existsSync(file)) return fallback
  try {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Cifrado del sistema no disponible')
    return JSON.parse(safeStorage.decryptString(readFileSync(file))) as T
  } catch (e) {
    securityLog('critical', 'STORE_DECRYPT_FAIL', `No se pudo descifrar ${file.split(/[\\/]/).pop()}: ${(e as Error).message}`)
    return fallback
  }
}
export function writeSecure(file: string, data: unknown): void {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('El cifrado del sistema no está disponible; no se guardarán datos sensibles')
  const tmp = file + '.tmp'
  writeFileSync(tmp, safeStorage.encryptString(JSON.stringify(data)))
  renameSync(tmp, file)
}
