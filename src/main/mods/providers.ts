import type { Loader, ModHit, ProjectType, Provider, SearchInput } from '@shared/types'
import { getJson } from '../net'

const MR = 'https://api.modrinth.com/v2'
const CF = 'https://api.curseforge.com/v1'
const CF_CLASS: Record<ProjectType, number> = { mod: 6, resourcepack: 12, shader: 6552, modpack: 4471 }
const CF_LOADER: Record<string, number> = { forge: 1, fabric: 4, quilt: 5, neoforge: 6 }
declare const __CF_KEY__: string // se inyecta al compilar desde el secreto CURSEFORGE_API_KEY
const cfHeaders = (user: string) => {
  const k = user || (typeof __CF_KEY__ === 'string' ? __CF_KEY__ : '')
  if (!k) throw new Error('Configura tu API key de CurseForge en Ajustes → APIs')
  return { 'x-api-key': k }
}

export async function searchProjects(p: SearchInput, cfKey: string): Promise<{ hits: ModHit[]; total: number }> {
  if (p.provider === 'modrinth') {
    const facets: string[][] = [[`project_type:${p.type}`]]
    if (p.mcVersion && p.type !== 'modpack') facets.push([`versions:${p.mcVersion}`])
    if (p.category) facets.push([`categories:${p.category}`])
    if (p.type === 'mod' && p.loader && p.loader !== 'vanilla') facets.push(p.loader === 'quilt' ? ['categories:quilt', 'categories:fabric'] : [`categories:${p.loader}`])
    const q = new URLSearchParams({ query: p.query, limit: '20', offset: String(p.offset), facets: JSON.stringify(facets), index: p.query ? 'relevance' : 'downloads' })
    const r = await getJson<any>(`${MR}/search?${q}`)
    return { total: r.total_hits, hits: r.hits.map((h: any): ModHit => ({ provider: 'modrinth', id: h.project_id, slug: h.slug, title: h.title, description: h.description, author: h.author, downloads: h.downloads, iconUrl: h.icon_url || undefined, projectType: p.type, categories: h.display_categories ?? h.categories })) }
  }
  const q = new URLSearchParams({ gameId: '432', classId: String(CF_CLASS[p.type]), searchFilter: p.query, pageSize: '20', index: String(p.offset), sortField: '2', sortOrder: 'desc' })
  if (p.mcVersion && p.type !== 'modpack') q.set('gameVersion', p.mcVersion)
  if (p.type === 'mod' && p.loader && CF_LOADER[p.loader]) q.set('modLoaderType', String(CF_LOADER[p.loader]))
  const r = await getJson<any>(`${CF}/mods/search?${q}`, cfHeaders(cfKey))
  return { total: r.pagination?.totalCount ?? r.data.length, hits: r.data.map((m: any): ModHit => ({ provider: 'curseforge', id: String(m.id), slug: m.slug, title: m.name, description: m.summary, author: m.authors?.[0]?.name ?? '', downloads: m.downloadCount, iconUrl: m.logo?.thumbnailUrl, projectType: p.type })) }
}

export interface ResolvedFile { projectId: string; version?: string; title: string; fileName: string; url: string; sha1?: string; sha512?: string; deps: string[] }
export async function resolveFile(provider: Provider, id: string, type: ProjectType, mc: string, loader: Loader, cfKey: string): Promise<ResolvedFile> {
  if (provider === 'modrinth') {
    const q = new URLSearchParams()
    if (type !== 'modpack') q.set('game_versions', JSON.stringify([mc]))
    if (type === 'mod') q.set('loaders', JSON.stringify(loader === 'quilt' ? ['quilt', 'fabric'] : [loader]))
    const [vers, proj] = await Promise.all([getJson<any[]>(`${MR}/project/${id}/version?${q}`), getJson<any>(`${MR}/project/${id}`)])
    const v = vers.find((x) => x.version_type === 'release') ?? vers[0]
    if (!v) throw new Error(`"${proj.title}" no tiene versión compatible con ${mc}${type === 'mod' ? ' / ' + loader : ''}`)
    const f = v.files.find((x: any) => x.primary) ?? v.files[0]
    return { projectId: id, version: v.version_number, title: proj.title, fileName: f.filename, url: f.url, sha1: f.hashes?.sha1, sha512: f.hashes?.sha512, deps: v.dependencies.filter((d: any) => d.dependency_type === 'required' && d.project_id).map((d: any) => d.project_id) }
  }
  const h = cfHeaders(cfKey)
  const q = new URLSearchParams({ gameVersion: mc, pageSize: '10' })
  if (type === 'mod' && CF_LOADER[loader]) q.set('modLoaderType', String(CF_LOADER[loader]))
  const [files, proj] = await Promise.all([getJson<any>(`${CF}/mods/${id}/files?${q}`, h), getJson<any>(`${CF}/mods/${id}`, h)])
  const f = files.data.find((x: any) => x.releaseType === 1) ?? files.data[0]
  if (!f) throw new Error(`"${proj.data.name}" no tiene archivo compatible con ${mc}`)
  if (!f.downloadUrl) throw new Error(`El autor de "${proj.data.name}" no permite descargas externas. Descárgalo desde CurseForge.`)
  return { projectId: id, version: f.displayName, title: proj.data.name, fileName: f.fileName, url: f.downloadUrl, sha1: f.hashes?.find((x: any) => x.algo === 1)?.value, deps: (f.dependencies ?? []).filter((d: any) => d.relationType === 3).map((d: any) => String(d.modId)) }
}
