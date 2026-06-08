/**
 * Thin client for /api/taxonomy/* with session-scoped caching so each kind
 * (makes, models for a make, trims for make+model) hits the backend once per session.
 * Server-side these are already cached for 24h; this layer keeps it to one round-trip
 * per user across landing → intake → result navigation.
 */

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'
const SESSION_KEY = 'taxonomy-v1'

export type TaxonomyItem = { name: string; count: number }

type Cache = {
  makes?: TaxonomyItem[]
  models: Record<string, TaxonomyItem[]>            // key: make
  trims:  Record<string, TaxonomyItem[]>            // key: `${make}|${model}`
  years:  Record<string, TaxonomyItem[]>            // key: `${make}|${model}` ("" when not set)
}

function readCache(): Cache {
  const empty: Cache = { models: {}, trims: {}, years: {} }
  if (typeof window === 'undefined') return empty
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as Cache
    return {
      makes:  parsed.makes,
      models: parsed.models ?? {},
      trims:  parsed.trims  ?? {},
      years:  parsed.years  ?? {},
    }
  } catch {
    return empty
  }
}

function writeCache(c: Cache) {
  if (typeof window === 'undefined') return
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(c)) } catch { /* quota — ignore */ }
}

async function getJson(url: string): Promise<TaxonomyItem[]> {
  try {
    const res = await fetch(url)
    if (!res.ok) return []
    return (await res.json()) as TaxonomyItem[]
  } catch {
    return []
  }
}

export async function fetchMakes(): Promise<TaxonomyItem[]> {
  const c = readCache()
  if (c.makes) return c.makes
  const data = await getJson(`${API}/api/taxonomy/makes`)
  c.makes = data; writeCache(c)
  return data
}

export async function fetchModels(make: string): Promise<TaxonomyItem[]> {
  if (!make) return []
  const c = readCache()
  if (c.models[make]) return c.models[make]
  const data = await getJson(`${API}/api/taxonomy/models?make=${encodeURIComponent(make)}`)
  c.models[make] = data; writeCache(c)
  return data
}

export async function fetchTrims(make: string, model: string): Promise<TaxonomyItem[]> {
  if (!make || !model) return []
  const key = `${make}|${model}`
  const c = readCache()
  if (c.trims[key]) return c.trims[key]
  const data = await getJson(`${API}/api/taxonomy/trims?make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}`)
  c.trims[key] = data; writeCache(c)
  return data
}

export async function fetchYears(make: string, model: string): Promise<TaxonomyItem[]> {
  const key = `${make || ''}|${model || ''}`
  const c = readCache()
  if (c.years[key]) return c.years[key]
  const qs = new URLSearchParams()
  if (make)  qs.set('make',  make)
  if (model) qs.set('model', model)
  const data = await getJson(`${API}/api/taxonomy/years${qs.toString() ? '?' + qs.toString() : ''}`)
  c.years[key] = data; writeCache(c)
  return data
}
