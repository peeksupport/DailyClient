import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

const shared = resolve('src/shared')

// CSP estricta solo en el build empaquetado (en dev Vite necesita scripts inline para HMR)
const csp = {
  name: 'dc-csp',
  apply: 'build' as const,
  transformIndexHtml: (html: string) =>
    html.replace(
      '<!--CSP-->',
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://cdn.modrinth.com https://www.minecraft.net https://launchercontent.mojang.com https://media.forgecdn.net https://media.curseforge.com; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'">`
    )
}

export default defineConfig({
  main: { define: { __CF_KEY__: JSON.stringify(process.env.CURSEFORGE_API_KEY ?? '') }, plugins: [externalizeDepsPlugin()], resolve: { alias: { '@shared': shared } } },
  preload: { plugins: [externalizeDepsPlugin({ exclude: [] })], resolve: { alias: { '@shared': shared } } },
  renderer: {
    plugins: [react(), csp],
    resolve: { alias: { '@shared': shared, '@': resolve('src/renderer/src') } }
  }
})
