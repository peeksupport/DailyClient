// Deriva las claves PÚBLICAS desde los secretos de GitHub y las escribe antes de compilar.
import { createPrivateKey, createPublicKey } from 'crypto'
import { readFileSync, writeFileSync } from 'fs'
const pub = (pem) => (pem && pem.trim() ? createPublicKey(createPrivateKey(pem)).export({ type: 'spki', format: 'der' }).toString('base64') : '')
const stable = pub(process.env.KEY_STABLE), beta = pub(process.env.KEY_BETA)
if (stable || beta) {
  const f = 'src/shared/constants.ts'; const src = readFileSync(f, 'utf8'); const re = /publicKeys: \{ stable: '[^']*', beta: '[^']*' \}/
  if (!re.test(src)) throw new Error('No se encontró publicKeys en constants.ts')
  writeFileSync(f, src.replace(re, `publicKeys: { stable: '${stable}', beta: '${beta}' }`))
  console.log('Verificación de firma activada en esta versión')
}
