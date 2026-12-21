import { describe, it, expect } from 'vitest'
import { makeTranslator } from '../src/shared/i18n'
import { EN } from '../src/renderer/src/lib/en'

const tr = makeTranslator(EN)
describe('traductor', () => {
  it('traduce textos exactos y conserva espacios', () => { expect(tr('Lanzar')).toBe('Play'); expect(tr(' Inicio ')).toBe(' Home ') })
  it('traduce plantillas con variables', () => {
    expect(tr('Descargando Sodium')).toBe('Downloading Sodium')
    expect(tr('{0} mods con actualización'.replace('{0}', '3'))).toBe('3 mods with updates')
    expect(tr('Copia de «Mi mundo» (12 archivos)')).toBe('Backup of "Mi mundo" (12 files)')
  })
  it('deja intacto lo desconocido (nombres de mods, etc.)', () => expect(tr('Sodium 0.5.8')).toBe('Sodium 0.5.8'))
  it('prefiere la plantilla más específica', () => expect(tr('Actualizar → 1.2.0')).toBe('Update → 1.2.0'))
})
