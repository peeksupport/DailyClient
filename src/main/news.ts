import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { NewsItem } from '@shared/types'
import { UPDATE_CONFIG } from '@shared/constants'
import { getJson } from './net'
import { log } from './logger'
import { P } from './paths'

const mem = new Map<string, { at: number; items: NewsItem[] }>()
const str = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n)
const plain = (md: string) => md.replace(/```[\s\S]*?```/g, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_`>~]/g, '').replace(/\s+/g, ' ').trim()
const okImg = (u?: string) => (u && /^https:\/\/(www\.minecraft\.net|launchercontent\.mojang\.com)\//.test(u) ? u : undefined)
const okUrl = (u: string, host: RegExp) => (host.test(u) ? u : '')

async function minecraft(lang: 'es' | 'en'): Promise<NewsItem[]> {
  const loc = lang === 'es' ? 'es-es' : 'en-us'
  try {
    const j = await getJson<any>(`https://www.minecraft.net/content/minecraft-net/_jcr_content.articles.grid?tagsPath=minecraft:article/news&offset=0&pageSize=24&lang=/content/minecraft-net/language-masters/${loc}`)
    const out = (j.article_grid ?? []).map((a: any): NewsItem => {
      const t = a.default_tile ?? {}; const u = new URL(String(a.article_url ?? a.articleURL ?? ''), 'https://www.minecraft.net').href
      return { id: u, title: str(t.title, 160), summary: str(t.sub_header, 300) || undefined, image: okImg(t.image?.imageURL ? new URL(t.image.imageURL, 'https://www.minecraft.net').href : undefined), url: okUrl(u, /^https:\/\/www\.minecraft\.net\//), date: Date.parse(a.publish_date) || 0, category: str(a.primary_category ?? 'News', 30), source: 'minecraft' }
    }).filter((n: NewsItem) => n.title && n.url)
    if (out.length) return out
  } catch (e) { log('warn', 'news', `Noticias principales no disponibles: ${(e as Error).message}`) }
  // Respaldo: notas de versión oficiales de Java Edition
  const j = await getJson<any>('https://launchercontent.mojang.com/v2/javaPatchNotes.json')
  return (j.entries ?? []).slice(0, 24).map((e: any): NewsItem => {
    const v = str(e.version, 40); const slug = e.type === 'snapshot' ? `minecraft-snapshot-${v}` : `minecraft-java-edition-${v.replace(/\./g, '-')}`
    return { id: str(e.id ?? v, 80), title: str(e.title, 160), summary: str(e.shortText, 300) || undefined, image: okImg(e.image?.url ? 'https://launchercontent.mojang.com' + e.image.url : undefined), url: `https://www.minecraft.net/${loc}/article/${slug}`, date: Date.parse(e.date) || 0, category: e.type === 'snapshot' ? 'Snapshot' : 'Release', source: 'minecraft' }
  }).filter((n: NewsItem) => n.title)
}
async function daily(): Promise<NewsItem[]> {
  if (!UPDATE_CONFIG.repo) return []
  const r = await getJson<any[]>(`https://api.github.com/repos/${UPDATE_CONFIG.repo}/releases?per_page=15`)
  return r.filter((x) => !x.draft).map((x): NewsItem => ({ id: String(x.id), title: str(x.name || x.tag_name, 120), summary: str(plain(String(x.body ?? '')), 320) || undefined, url: okUrl(String(x.html_url), /^https:\/\/github\.com\//), date: Date.parse(x.published_at) || 0, category: x.prerelease ? 'Beta' : 'Release', source: 'daily' })).filter((n) => n.url)
}
/** Noticias con caché en memoria (15 min) y en disco (funciona sin conexión). */
export async function getNews(source: 'minecraft' | 'daily', lang: 'es' | 'en'): Promise<NewsItem[]> {
  const key = `${source}-${lang === 'es' ? 'es' : 'en'}`; const hit = mem.get(key)
  if (hit && Date.now() - hit.at < 900_000) return hit.items
  const file = join(P.config, `news-${key}.json`)
  try {
    const items = (source === 'daily' ? await daily() : await minecraft(lang === 'es' ? 'es' : 'en')).sort((a, b) => b.date - a.date)
    mem.set(key, { at: Date.now(), items }); try { writeFileSync(file, JSON.stringify(items)) } catch { /* noop */ }
    return items
  } catch (e) {
    try { return JSON.parse(readFileSync(file, 'utf8')) as NewsItem[] } catch { throw e }
  }
}
