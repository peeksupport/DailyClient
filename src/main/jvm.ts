import { securityLog } from './logger'

const FORBIDDEN = /^-(javaagent|agentlib|agentpath|Xbootclasspath|Xrun|Xm[sx]|cp$|classpath|jar$|Djava\.library\.path|Djava\.security|XX:[+-]?(OnError|OnOutOfMemoryError|Flags|VMOptionsFile)|-(upgrade-)?module-path|p$)/i
/** Los argumentos JVM de usuario se filtran: sin agentes ni cambios de classpath/seguridad. */
export function parseJvmArgs(s: string): string[] {
  const out: string[] = []
  for (const a of s.split(/\s+/).filter(Boolean)) {
    if (!a.startsWith('-') || FORBIDDEN.test(a)) { securityLog('warn', 'JVM_ARG_REJECTED', `Argumento JVM rechazado: ${a.slice(0, 60)}`); continue }
    out.push(a)
  }
  return out.slice(0, 60)
}
