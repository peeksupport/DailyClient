// Genera un par Ed25519 por canal. La clave pública (base64 SPKI) va en src/shared/constants.ts.
// La privada NUNCA se sube al repo (carpeta keys/ ignorada).
import { generateKeyPairSync } from 'crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
mkdirSync('keys', { recursive: true })
const pub = {}
for (const ch of ['stable', 'beta']) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  writeFileSync(`keys/${ch}.private.pem`, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
  pub[ch] = publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
}
const f = 'src/shared/constants.ts'; const src = readFileSync(f, 'utf8')
writeFileSync(f, src.replace(/publicKeys: \{ stable: '[^']*', beta: '[^']*' \}/, `publicKeys: { stable: '${pub.stable}', beta: '${pub.beta}' }`))
console.log('✔ Claves públicas escritas en src/shared/constants.ts\n\nAhora crea DOS secretos en GitHub (Settings → Secrets and variables → Actions → New repository secret):\n  UPDATE_KEY_STABLE = contenido COMPLETO de keys/stable.private.pem\n  UPDATE_KEY_BETA   = contenido COMPLETO de keys/beta.private.pem\nNo subas la carpeta keys/ (ya está en .gitignore).')
