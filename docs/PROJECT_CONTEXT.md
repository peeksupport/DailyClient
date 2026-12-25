# DailyClient · Contexto del proyecto (léeme primero)

**Qué es:** launcher/cliente de Minecraft Java propio, solo Windows, solo cuentas premium. Autor: imchahinee. Versión mostrada: **0.07** (semver `0.0.7`).
**Estilo:** moderno y profesional estilo OneClient (hero a pantalla completa, tarjetas de instancias abajo, nav Inicio/Versiones/Buscar/Armario). Sin colores futuristas. Animaciones suaves, desactivables en Ajustes (por defecto ON).
**Reglas de trabajo del usuario:** ahorrar tokens, hacer lo más importante primero, mandar `.zip` checkpoint cuando queden pocos tokens, NO abrir el cliente ni sacar capturas (lo prueba él).

## Stack (decidido)
Electron 33 + electron-vite + React 18 + TypeScript. Poppins (empaquetada). Sin librerías de UI. Ver `docs/ARCHITECTURE.md`.
Estructura: `src/main` (Node/Electron, toda la lógica sensible), `src/preload` (puente mínimo), `src/renderer` (UI), `src/shared` (tipos, canales IPC `IpcMap`/`EventMap`, constantes).
Para añadir una función: 1) tipo en `shared/types.ts`, 2) canal en `shared/ipc.ts`, 3) `handle(...)` en `main/handlers.ts`, 4) usar `invoke('canal', ...)` en el renderer.

## Estado de funciones (v0.05)
| Área | Estado |
|---|---|
| Login Microsoft OAuth2+PKCE, multi-cuenta, tokens cifrados (DPAPI), revocar | ✅ Azure ID integrado; falta aprobación de Mojang (aka.ms/AppRegInfo) |
| Instancias (carpetas separadas), duplicar, fondo propio, servidor automático al iniciar | ✅ |
| Loaders: Vanilla, Fabric, Quilt, **Forge, NeoForge** (instalador oficial verificado) | ✅ Forge solo MC ≥1.13 |
| Java Temurin auto-descargado (SHA-256) | ✅ |
| Mods / resource packs / shaders / **modpacks (.mrpack de Modrinth)** | ✅ CurseForge: mods/packs/shaders (necesita API key); modpacks CurseForge ⬜ |
| **Gestor de contenido**: activar/desactivar, eliminar, **actualizar mods** (Modrinth por hash) | ✅ |
| Skins con **vista 3D** (skinview3d), biblioteca, previsualizar, capas | ✅ |
| Exportar/importar `.dcinstance` y `.mrpack` (Fabric/Quilt/Forge/NeoForge) | ✅ |
| Integridad: mods (HMAC) **+ cliente y librerías de Mojang (SHA-1)**, reparación | ✅ |
| Discord Rich Presence | ✅ ID integrado; subir asset `logo` |
| Actualizaciones firmadas Ed25519 vía **GitHub Releases** (estable/beta) + rollback | ✅ falta `UPDATE_CONFIG.repo` y claves |
| Token nunca en logs (redacción) · informe de diagnóstico sin secretos · tests de seguridad (vitest) en CI | ✅ |
| Ventana recuerda tamaño/posición · catálogo de versiones offline · error boundary | ✅ |
| **Copias de seguridad** (manual/auto, restaurar, importar/exportar) · **perfiles de mods** · **incompatibilidades** · autoreparación · reintentos · registros con niveles | ✅ (v0.03) |
| **Noticias** (Minecraft + DailyClient) · **Capturas** (galería, copiar, guardar, papelera) · **Inglés/Español** (traducción en el DOM, diccionario `lib/en.ts`) · actualizaciones silenciosas con aviso, progreso y novedades · `npm run release` / `npm run keys` | ✅ (v0.04) |
| Firma de código (certificado) | ⬜ requiere certificado |
| Detección de inyección DLL / hollowing, sandbox real de mods (AppContainer) | ⬜ requiere módulo nativo |

## Build y publicación
GitHub Actions (`.github/workflows/build.yml`) compila en `windows-latest` y genera instalador NSIS + portable. Push a `main` → artefacto descargable; etiqueta `vX.Y.Z` → Release con los .exe y SHA256SUMS. NUNCA subir el *client secret* de Discord (no se usa: Rich Presence no lo necesita).

## Cómo publicar con actualizaciones automáticas
`npm run keys` → pegar claves PÚBLICAS en `constants.ts` y poner `UPDATE_CONFIG.repo = 'usuario/repo'`; guardar las PEM privadas como secretos `UPDATE_KEY_STABLE` / `UPDATE_KEY_BETA`; subir versión en `package.json`; `git tag vX.Y.Z && git push --tags`. Beta = etiqueta fija `beta`.

## Pendiente / siguiente
1. Probar en Windows y confirmar el login (Azure: plataforma "Mobile and desktop" con `http://localhost`, cuentas personales permitidas, "Allow public client flows" = Sí).
2. Subir asset `logo` en Discord → Rich Presence → Art Assets.
3. Ideas: modpacks de CurseForge, importar desde .minecraft (con permiso), noticias, capturas, bandeja del sistema, idioma inglés, módulo nativo anti-inyección.
4. Generar claves de update, montar CDN, firmar instalador.

## Notas de la v0.04
- Repo de publicación: `peeksupport/DailyClient` (`UPDATE_CONFIG.repo`). Si se vuelve privado, las actualizaciones dejan de funcionar (descarga anónima): usar un repo público solo de Releases.
- Idioma: el texto fuente está en español; para añadir/cambiar textos, añadir la clave en `src/renderer/src/lib/en.ts`. Lo que no esté en el diccionario se muestra en español.

## Notas de la v0.05
- Minecraft usa numeración por años (26.1, 26.2…): no asumir `1.x`. Imagen por versión: `main/art.ts` (índice `javaPatchNotes.json` de Mojang).
- Ajustes: `shared/defaults.ts` es la fuente de valores por defecto; la UI (`pages/Settings.tsx`) declara cada fila con icono, descripción y botón de restablecer.
- Rendimiento: `meta-sha.json` (versión verificada → arranque sin red), `hash-cache.json` (hash por tamaño+fecha), bucles de verificación en paralelo, loader fijado en el primer arranque.
- Actualizador: sin claves usa GitHub Releases + SHA-256; con claves exige firma Ed25519.

## Notas de la v0.07
- Páginas: `home`, `versions`, `search`, `news`, `screens`, `wardrobe`, `settings`, `instance` (`pages/InstancePage.tsx`, pestañas con `InstTab`). El engranaje de Home abre la página de la instancia.
- Estadísticas por instancia: `sessions.json` (se escribe al cerrar el juego). Mundos: `main/worlds.ts`.
- CI: un push a `main` con una versión NUEVA en package.json crea la Release `vX.Y.Z` automáticamente; si ya existe, no la toca (las actualizaciones se basan en la versión).

## Notas de la v0.08
- Skins: Mojang entrega las texturas con `http://`; `textureData` las pasa a HTTPS.
- Primer uso: `pages/Welcome.tsx` (ajustes `onboarded` y `buttonStyle`). El estilo de botones se aplica con `data-btn` en `<html>`.
- Publicar: `actualizar.bat` (copia la carpeta sobre un clon del repo y hace push a `main`). Subir siempre `version` en package.json y añadir la sección en CHANGELOG. No borra archivos del repo.
- Pendiente: mods de CurseForge (siguiente actualización).

## Notas de la v0.09
- Fondos: `main/art.ts` descarga los paquetes oficiales de minecraft.net/collectibles (`wallpaperFor`). Añadir ahí cada drop nuevo.
- CurseForge: clave del usuario (Ajustes → APIs) o secreto de GitHub `CURSEFORGE_API_KEY` inyectado al compilar. Pendiente: modpacks y actualizaciones de mods de CurseForge.
- Archivos añadidos desde el PC: en el lock con `url: ''` (no se re-descargan ni se borran al reparar).
