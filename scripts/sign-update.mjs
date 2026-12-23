// uso: node scripts/sign-update.mjs --channel stable --version 0.0.2 --file DailyClient-Setup.exe --url https://cdn/.. [--notes "..."] [--prev prev.json]
import { createHash, createPrivateKey, sign } from 'crypto'
import { readFileSync, writeFileSync, statSync } from 'fs'
const label = (v) => { const m = v.match(/^0\.0\.(\d+)$/); return m ? `0.${m[1].padStart(2, '0')}` : v }
function changelogFor(v) {
  try { const sec = readFileSync('src/renderer/src/assets/CHANGELOG.md', 'utf8').split(/^## /m).find((s) => s.startsWith(label(v))); return sec ? sec.split('\n').slice(1).join('\n').trim().slice(0, 2000) : '' } catch { return '' }
}
const a = Object.fromEntries(process.argv.slice(2).reduce((r, v, i, x) => (v.startsWith('--') ? [...r, [v.slice(2), x[i + 1]]] : r), []))
const data = readFileSync(a.file)
const manifest = {
  channel: a.channel, version: a.version, url: a.url, notes: a.notes ?? changelogFor(a.version),
  sha256: createHash('sha256').update(data).digest('hex'), size: statSync(a.file).size,
  releasedAt: new Date().toISOString(), previous: a.prev ? (({ version, url, sha256 }) => ({ version, url, sha256 }))(JSON.parse(readFileSync(a.prev, 'utf8'))) : undefined
}
const body = Buffer.from(JSON.stringify(manifest))
const key = createPrivateKey(readFileSync(`keys/${a.channel}.private.pem`))
writeFileSync('latest.json', body)
writeFileSync('latest.json.sig', sign(null, body, key).toString('base64'))
console.log('Generados latest.json y latest.json.sig. Súbelos a /' + a.channel + '/ en el CDN.')
