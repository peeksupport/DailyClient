import { describe, it, expect, vi } from 'vitest'
import AdmZip from 'adm-zip'
import { tmpdir } from 'os'
import { join } from 'path'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
vi.mock('../src/main/logger', () => ({ securityLog: vi.fn() }))

import { hostAllowed } from '../src/shared/constants'
import { assertId, safeJoin } from '../src/main/paths'
import { parseJvmArgs } from '../src/main/jvm'
import { scanArchive } from '../src/main/zip'

describe('hostAllowed', () => {
  it('permite dominios oficiales por HTTPS', () => {
    expect(hostAllowed('https://cdn.modrinth.com/data/x.jar')).toBe(true)
    expect(hostAllowed('https://api.minecraftservices.com/minecraft/profile')).toBe(true)
  })
  it('rechaza HTTP, dominios parecidos y basura', () => {
    expect(hostAllowed('http://cdn.modrinth.com/x')).toBe(false)
    expect(hostAllowed('https://modrinth.com.evil.com/x')).toBe(false)
    expect(hostAllowed('https://notmodrinth.com/x')).toBe(false)
    expect(hostAllowed('not a url')).toBe(false)
  })
})
describe('safeJoin / assertId', () => {
  const base = join(tmpdir(), 'dc-base')
  it('acepta rutas relativas internas', () => expect(safeJoin(base, 'mods/a.jar')).toContain('a.jar'))
  it.each(['../x', 'a/../../x', '/etc/passwd', 'C:\\Windows\\x', 'a:b', 'a\0b'])('rechaza %s', (p) => expect(() => safeJoin(base, p)).toThrow())
  it('valida identificadores de instancia', () => {
    expect(assertId('123e4567-e89b-42d3-a456-426614174000')).toBeTruthy()
    expect(() => assertId('../../x')).toThrow()
  })
})
describe('parseJvmArgs', () => {
  it('conserva argumentos seguros y descarta peligrosos', () => {
    expect(parseJvmArgs('-XX:+UseG1GC -javaagent:evil.jar -Xmx99G -cp x --add-opens=java.base/java.lang=ALL-UNNAMED -Dfoo=1')).toEqual(['-XX:+UseG1GC', '--add-opens=java.base/java.lang=ALL-UNNAMED', '-Dfoo=1'])
  })
})
describe('scanArchive', () => {
  const make = (name: string, files: Record<string, string>) => { const z = new AdmZip(); for (const [k, v] of Object.entries(files)) z.addFile(k, Buffer.from(v)); const p = join(tmpdir(), name); z.writeZip(p); return p }
  it('acepta un mod con metadatos', () => expect(scanArchive(make('ok.jar', { 'fabric.mod.json': '{}', 'a.class': 'x' }), 'mod').ok).toBe(true))
  it('bloquea ejecutables dentro del jar', () => expect(scanArchive(make('bad.jar', { 'fabric.mod.json': '{}', 'drop.exe': 'MZ' }), 'mod').ok).toBe(false))
  it('rechaza archivos que no son zip', () => expect(scanArchive(__filename, 'mod').ok).toBe(false))
})

describe('parseJvmArgs: opciones que ejecutan comandos', () => {
  it('rechaza OnError, OnOutOfMemoryError y archivos de opciones', () => {
    expect(parseJvmArgs('-XX:OnError=calc -XX:OnOutOfMemoryError=calc -XX:VMOptionsFile=x -XX:Flags=x -XX:+UseG1GC')).toEqual(['-XX:+UseG1GC'])
  })
})
