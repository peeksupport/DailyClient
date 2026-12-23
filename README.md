# DailyClient 0.02
Launcher de Minecraft Java para Windows (cuentas premium). Electron + React + TypeScript.

## Empezar
```
npm install
npm run dev        # desarrollo
npm run typecheck
npm test           # pruebas de seguridad
npm run dist       # instalador NSIS en /dist (configura firma con CSC_LINK / CSC_KEY_PASSWORD)
```
## Publicar una versión (repositorio peeksupport/DailyClient)
1. **Una sola vez:** `npm run keys` (escribe las claves públicas en `constants.ts` y muestra qué secretos crear en GitHub: `UPDATE_KEY_STABLE` y `UPDATE_KEY_BETA`).
2. Escribe las novedades en `src/renderer/src/assets/CHANGELOG.md` (sección `## 0.05`, con bloque `### EN` para inglés).
3. `npm run release -- 0.0.5` → sube versión, hace commit, etiqueta `v0.0.5` y publica. GitHub compila y crea la Release con el instalador y el manifiesto firmado; las apps instaladas avisan solas.
4. Canal beta: Release con la etiqueta `beta`.

> **Sin claves también funciona:** si aún no ejecutaste `npm run keys`, la app comprueba la última Release pública y verifica el instalador con su SHA-256. Con claves, exige además la firma Ed25519.
> Las actualizaciones se descargan sin credenciales desde las Releases: **el repositorio (o un repositorio de Releases aparte) debe ser público**.

## Compilar el .exe con GitHub (sin instalar nada)
1. Sube el proyecto a un repositorio (`git init && git add . && git commit -m "DailyClient" && git branch -M main && git remote add origin <url> && git push -u origin main`).
2. Pestaña **Actions** → *Build DailyClient (Windows)* → cuando termine, descarga el artefacto `DailyClient-Windows` (instalador + portable).
3. Para una Release pública: `git tag v0.0.1 && git push origin v0.0.1`.
Firma de código (opcional): añade los secretos `CSC_LINK` y `CSC_KEY_PASSWORD` y el .exe saldrá firmado.

## Configuración
- **Azure y Discord ya vienen integrados** (IDs públicos en `src/shared/constants.ts`). El *client secret* de Discord no se usa ni se guarda.
- **Aprobación de Mojang:** una app nueva de Azure debe aprobarse en https://aka.ms/AppRegInfo para que el login llegue a Minecraft.
- **CurseForge (opcional):** API key en Ajustes → Privacidad y servicios.
- **Actualizaciones automáticas (GitHub):** `npm run keys`; pega las claves públicas y `repo: 'usuario/repo'` en `src/shared/constants.ts`; guarda `keys/stable.private.pem` y `keys/beta.private.pem` como secretos `UPDATE_KEY_STABLE` y `UPDATE_KEY_BETA` del repo. Después, cada etiqueta `vX.Y.Z` (o `beta`) publica el instalador y su manifiesto firmado, y la app avisa sola.
Lee `docs/PROJECT_CONTEXT.md` (estado) y `docs/SECURITY.md` (seguridad).
