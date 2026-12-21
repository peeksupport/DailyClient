# Seguridad · estado de los 39 puntos
✅ implementado · 🟡 parcial / requiere configuración · ⬜ pendiente (requiere trabajo nativo o infraestructura)

| # | Punto | Estado | Cómo |
|---|---|---|---|
| 1-2 | OAuth 2.0 oficial + 2FA/MFA | ✅ | PKCE en navegador del sistema; el cliente nunca ve credenciales (`auth/microsoft.ts`) |
| 3, 28 | Tokens, ajustes y config cifrados | ✅ | `safeStorage` (DPAPI); nunca texto plano (`secure-store.ts`) |
| 4 | Revocar sesiones | ✅ | Cerrar sesión local + enlace de revocación de Microsoft |
| 5, 38 | Anti-phishing y avisos | ✅ | Avisos en Cuentas; nunca se piden códigos |
| 6, 35 | Firma de ejecutables / certificado | 🟡 | `electron-builder.yml` listo; falta certificado (`CSC_LINK`) |
| 7 | SHA-256/SHA-1/SHA-512 de descargas | ✅ | `net.download()` rechaza y registra desajustes |
| 8, 37 | Integridad al iniciar + autoreparación | ✅ | Mods/packs: lock firmado con HMAC fuera de la carpeta del juego. Juego: cliente y librerías contra SHA-1 oficiales de Mojang; lo alterado se borra y se re-descarga |
| 9, 31 | Anti-tampering del launcher | 🟡 | Fuses (RunAsNode off, solo asar, sin inspect); integridad de asar opt-in `DC_ASAR_INTEGRITY=1` |
| 10 | Detección DLL injection / hollowing | ⬜ | Solo guard de depuradores; requiere addon nativo |
| 11-14 | Updates firmadas, verificación, rollback, canales | ✅ | Ed25519 por canal (`updater.ts`, `scripts/`) |
| 15, 16, 34 | Proceso aislado, mínimo privilegio, sin admin | 🟡 | Juego en proceso hijo, `asInvoker`, aviso si es admin; AppContainer ⬜ |
| 17, 33 | Instancias separadas, no tocar .minecraft | ✅ | Todo en `%APPDATA%/DailyClient` |
| 18, 24 | Restricciones/escaneo de mods | 🟡 | Escaneo estático (ejecutables, zip-slip, zip-bomb); sandbox real ⬜ |
| 19-22 | HTTPS/TLS1.2+, pinning, MITM | ✅/🟡 | Red por Chromium (`net.fetch`), lista blanca de dominios, pinning SPKI (`PINNED_SPKI` vacío) |
| 23 | Sin adware | ✅ | Sin terceros |
| 25 | Fuentes no oficiales | ✅ | Solo dominios permitidos (`ALLOWED_HOSTS`) |
| 26, 36 | Comportamiento anómalo / logs | ✅ | `security.log` JSONL visible en Ajustes → Seguridad |
| 27, 29, 30 | Telemetría opt-in, privacidad | ✅ | No se envía nada; ver `PRIVACY.md` |
| 32 | Multi-cuenta segura | ✅ | |
| 39 | Compatibilidad antivirus | 🟡 | Sin ofuscación ni inyección; firmar ayuda |

Otras medidas: contextIsolation + sandbox + CSP estricta, IPC validando origen, navegación bloqueada, JVM args filtrados (sin `-javaagent`), extracción ZIP segura, `safeJoin` contra path traversal.

Nuevo en 0.02: el token de acceso se redacta de la consola y del informe de diagnóstico; no se puede instalar ni modificar contenido si el registro de integridad no es válido; tests automáticos de rutas, dominios, argumentos JVM y escaneo de archivos (`npm test`). Nota: los instaladores de Forge/NeoForge, al ejecutarse, descargan librerías por su cuenta (fuera de la lista blanca de dominios de DailyClient); el instalador en sí sí se verifica por SHA-1.
