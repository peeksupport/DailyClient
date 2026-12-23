import { describe, it, expect, vi } from 'vitest'
import { tmpdir } from 'os'
vi.mock('electron', () => ({ app: { getPath: () => tmpdir() }, nativeImage: {} }))
vi.mock('../src/main/logger', () => ({ securityLog: vi.fn(), log: vi.fn() }))
import { articleSlugs } from '../src/main/art'

describe('articleSlugs', () => {
  it('versiones por año y clásicas', () => {
    expect(articleSlugs('26.2')[0]).toBe('minecraft-java-edition-26-2')
    expect(articleSlugs('1.21.1')).toEqual(['minecraft-java-edition-1-21-1', 'minecraft-java-edition-1-21'])
  })
  it('snapshots: primero su artículo y luego la versión base', () => {
    const s = articleSlugs('26.1-snapshot-1'); expect(s[0]).toBe('minecraft-snapshot-26-1-snapshot-1'); expect(s).toContain('minecraft-java-edition-26-1')
  })
})
