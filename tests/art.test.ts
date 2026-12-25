import { describe, it, expect, vi } from 'vitest'
import { tmpdir } from 'os'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir() }, nativeImage: {}, net: {} }))
vi.mock('../src/main/logger', () => ({ securityLog: vi.fn(), log: vi.fn() }))
import { GENERIC, wallpaperFor } from '../src/main/art'

describe('wallpaperFor', () => {
  it('versiones por año y clásicas', () => {
    expect(wallpaperFor('26.1')).toBe('wallpapers_tiny_takeover_drop.zip')
    expect(wallpaperFor('1.21.1')).toBe('wallpapers_tricky_trials_update2.zip')
    expect(wallpaperFor('1.20.1')).toBe('Minecraft_Trails_and_Tales_.Net.zip')
  })
  it('sin paquete propio usa la edición Java', () => { expect(wallpaperFor('1.8.9')).toBe(GENERIC); expect(wallpaperFor('25w14a')).toBe(GENERIC) })
})
