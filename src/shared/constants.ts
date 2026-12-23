export const APP_NAME = 'DailyClient'
/** 0.0.4 → "0.04" (la versión semver se mantiene en package.json). */
export const versionLabel = (v: string) => { const m = v.match(/^0\.0\.(\d+)$/); return m ? `0.${m[1].padStart(2, '0')}` : v }

/** Client ID de Discord (Rich Presence). Es público; NUNCA pongas aquí el "client secret". */
export const DEFAULT_DISCORD_CLIENT_ID = '1583625416437010494'
/** Client ID público de la app de Azure (no es un secreto). Se puede sobrescribir en Ajustes → Cuentas. */
export const DEFAULT_MS_CLIENT_ID = '777e86be-a7c1-4cf5-84a1-379eb6adbda8'

/** Solo se permiten conexiones HTTPS a estos dominios (y subdominios). Todo lo demás se bloquea y se registra. */
export const ALLOWED_HOSTS = [
  'modrinth.com', 'curseforge.com', 'forgecdn.net',
  'mojang.com', 'minecraft.net', 'minecraftservices.com',
  'fabricmc.net', 'quiltmc.org', 'minecraftforge.net', 'neoforged.net', 'adoptium.net',
  'github.com', 'githubusercontent.com',
  'microsoftonline.com', 'live.com', 'xboxlive.com',
  'githubusercontent.com'
]
export function hostAllowed(url: string): boolean {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:') return false
    return ALLOWED_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))
  } catch { return false }
}

/** Actualizaciones firmadas (Ed25519). Generar claves con `npm run keys` y pegar aquí las PÚBLICAS (base64 SPKI). */
export const UPDATE_CONFIG = {
  /** "usuario/repositorio" de GitHub donde publicas las Releases. Ej: 'imchahinee/DailyClient' */
  repo: 'peeksupport/DailyClient',
  publicKeys: { stable: '', beta: '' } as Record<'stable' | 'beta', string>
}
/** stable = última Release; beta = Release con la etiqueta fija "beta". */
export const updateBase = (ch: 'stable' | 'beta') =>
  ch === 'stable' ? `https://github.com/${UPDATE_CONFIG.repo}/releases/latest/download` : `https://github.com/${UPDATE_CONFIG.repo}/releases/download/beta`

/** Certificate pinning: hostname -> hashes SPKI sha256 (base64) aceptados. Vacío = validación normal de Chromium. */
export const PINNED_SPKI: Record<string, string[]> = {}

export const DEFAULT_JVM_ARGS =
  '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20'
