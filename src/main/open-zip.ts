import AdmZip from 'adm-zip'
import { readFileSync } from 'fs'

/**
 * adm-zip falla con «Descriptor data is malformed» en ZIP válidos que usan «data descriptor» (bit 3),
 * habituales en exportaciones de otros launchers. El directorio central ya trae CRC y tamaños reales:
 * se copian a cada cabecera local y se quita el bit, así adm-zip sigue comprobando el CRC.
 */
export function dropDescriptors(b: Buffer): Buffer {
  let end = b.length - 22; const min = Math.max(0, end - 0xffff)
  while (end >= min && b.readUInt32LE(end) !== 0x06054b50) end--
  if (end < min) return b
  let count = b.readUInt16LE(end + 10); let p = b.readUInt32LE(end + 16)
  if ((count === 0xffff || p === 0xffffffff) && end >= 20 && b.readUInt32LE(end - 20) === 0x07064b50) { // ZIP64
    const z = Number(b.readBigUInt64LE(end - 12))
    count = Number(b.readBigUInt64LE(z + 32)); p = Number(b.readBigUInt64LE(z + 48))
  }
  for (let i = 0; i < count && p + 46 <= b.length && b.readUInt32LE(p) === 0x02014b50; i++) {
    const flags = b.readUInt16LE(p + 8); const nameLen = b.readUInt16LE(p + 28); const extraLen = b.readUInt16LE(p + 30)
    if (flags & 8) {
      let local = b.readUInt32LE(p + 42)
      if (local === 0xffffffff) { // la posición real está en el campo extra ZIP64, tras los tamaños que no caben
        for (let x = p + 46 + nameLen; x + 4 <= p + 46 + nameLen + extraLen; x += 4 + b.readUInt16LE(x + 2)) {
          if (b.readUInt16LE(x) !== 1) continue
          const skip = (b.readUInt32LE(p + 24) === 0xffffffff ? 8 : 0) + (b.readUInt32LE(p + 20) === 0xffffffff ? 8 : 0)
          local = Number(b.readBigUInt64LE(x + 4 + skip)); break
        }
      }
      if (local + 30 <= b.length && b.readUInt32LE(local) === 0x04034b50) {
        b.writeUInt16LE(flags & ~8, p + 8)
        b.writeUInt16LE(b.readUInt16LE(local + 6) & ~8, local + 6)
        b.copy(b, local + 14, p + 16, p + 28) // CRC, tamaño comprimido y tamaño real
      }
    }
    p += 46 + nameLen + extraLen + b.readUInt16LE(p + 32)
  }
  return b
}
/** Abre un ZIP / JAR / mrpack de cualquier origen. */
export const openZip = (file: string): AdmZip => new AdmZip(dropDescriptors(readFileSync(file)))
