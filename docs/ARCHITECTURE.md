# Arquitectura (ADRs resumidos)
**ADR-1 Electron + React + TS (aceptado).** Alternativas: Tauri (binario pequeño, pero Rust y más tiempo), WPF/WinUI (nativo, UI menos flexible). Electron permite UI moderna rápida y un ecosistema Minecraft en Node (MCLC). Coste: tamaño y superficie de ataque → mitigado con sandbox, CSP, fuses e IPC mínimo.
**ADR-2 Toda la lógica sensible en `main`; renderer sin red ni Node.** El renderer solo habla por `IpcMap` tipado; el main valida origen y argumentos.
**ADR-3 Login en el navegador del sistema (PKCE loopback), no en webview embebida.** Evita capturar credenciales y soporta MFA/passkeys.
**ADR-4 Lanzamiento con minecraft-launcher-core.** Gestiona librerías/assets/natives; DailyClient añade Java verificado, loaders y comprobaciones previas.
**ADR-5 Integridad: lock firmado (HMAC con clave DPAPI) fuera de la carpeta del juego.** Un mod no puede reescribir su propio hash.
**ADR-6 Updates propias firmadas (Ed25519) en vez de electron-updater.** Canales con claves distintas y rollback explícito. Revisar si se prefiere electron-updater + firma Authenticode.
Flujo de datos: UI → `invoke` → handler → módulo (`accounts`, `instances`, `launcher`, `mods`, …) → red (`net.ts`, lista blanca) / disco (`%APPDATA%/DailyClient`). Eventos main→UI: `progress`, `game-state`, `game-log`, `security`, `*-changed`.
Revisar al crecer: Forge/NeoForge, sandbox nativo, caché de metadatos offline, tests de integración del flujo de login.
