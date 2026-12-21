import { describe, it, expect, vi } from 'vitest'
import { tmpdir } from 'os'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
vi.mock('../src/main/logger', () => ({ securityLog: vi.fn(), log: vi.fn() }))
import { withLock } from '../src/main/oplock'

describe('withLock', () => {
  it('serializa operaciones sobre el mismo recurso', async () => {
    const order: number[] = []
    const a = withLock('x', async () => { await new Promise((r) => setTimeout(r, 30)); order.push(1) })
    const b = withLock('x', async () => { order.push(2) })
    await Promise.all([a, b]); expect(order).toEqual([1, 2])
  })
  it('un error no bloquea la cola', async () => {
    await expect(withLock('y', async () => { throw new Error('x') })).rejects.toThrow()
    await expect(withLock('y', async () => 7)).resolves.toBe(7)
  })
})

import { DEFAULT_SETTINGS } from '../src/shared/defaults'
import { makeTranslator } from '../src/shared/i18n'
import { EN } from '../src/renderer/src/lib/en'
describe('ajustes y traducciones v0.05', () => {
  it('los valores por defecto tienen los tipos esperados', () => { expect(DEFAULT_SETTINGS.gamePriority).toBe('above'); expect(DEFAULT_SETTINGS.autoRepair).toBe(true); expect(DEFAULT_SETTINGS.telemetry).toBe(false) })
  it('traduce los textos del panel de ajustes', () => {
    const t = makeTranslator(EN)
    expect(t('Java y rendimiento')).toBe('Java and performance'); expect(t('Para instancias nuevas. Recomendado para tu equipo: 4.0 GB.')).toContain('Recommended for your computer: 4.0 GB')
  })
})
