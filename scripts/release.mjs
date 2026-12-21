// uso: npm run release -- 0.0.4   → sube la versión, hace commit, etiqueta y publica (GitHub compila y crea la Release)
import { execSync } from 'child_process'
import { readFileSync, writeFileSync } from 'fs'
const v = process.argv[2]
if (!/^\d+\.\d+\.\d+$/.test(v ?? '')) { console.error('Uso: npm run release -- 0.0.4'); process.exit(1) }
const label = (x) => { const m = x.match(/^0\.0\.(\d+)$/); return m ? `0.${m[1].padStart(2, '0')}` : x }
const log = readFileSync('src/renderer/src/assets/CHANGELOG.md', 'utf8')
if (!log.includes(`## ${label(v)}`)) { console.error(`Falta la sección "## ${label(v)}" en src/renderer/src/assets/CHANGELOG.md. Escribe las novedades primero.`); process.exit(1) }
const pkg = JSON.parse(readFileSync('package.json', 'utf8')); pkg.version = v
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')
const run = (c) => { console.log('> ' + c); execSync(c, { stdio: 'inherit' }) }
run('git add -A'); try { run(`git commit -m "Release v${v}"`) } catch { console.log('(sin cambios nuevos que confirmar, se continúa con la etiqueta)') }; run(`git tag v${v}`); run('git push origin HEAD'); run(`git push origin v${v}`)
console.log(`\n✔ Publicado v${v}. Mira el progreso en https://github.com/${JSON.parse(readFileSync('package.json', 'utf8')).repository ?? 'peeksupport/DailyClient'}/actions`)
