/* eslint-disable @next/next/no-img-element */
'use client'

import { Suspense, useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { trimStrings } from '@/lib/trim'
import { fetchMakes, fetchModels, fetchTrims, fetchYears, TaxonomyItem } from '@/lib/taxonomy'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

const PRICE_MAX = 200_000

type CarListing = {
  vin: string
  year: number
  make: string
  model: string
  trim: string | null
  condition: string | null
  price: number | null
  mileage: number | null
  exteriorColor: string | null
  dealerId: string | null
  dealerName: string | null
  dealerPhone: string | null
  dealerWebsite: string | null
  dealerAddress: string | null
  dealerDistance: number | null
  listingUrl: string | null
  imageUrl: string | null
  daysOnMarket: number | null
  source: string | null
}

type Filters = {
  make:        string
  model:       string
  trim:        string
  condition:   string
  minYear:     string
  maxYear:     string
  maxPrice:    string
  maxMileage:  string
  zipCode:     string
  radiusMiles: string
}

export default function DiscoverPage() {
  return (
    <Suspense fallback={
      <div className="page-bg">
        <Header solid />
        <main><div className="wrap page-section"><p>Loading…</p></div></main>
      </div>
    }>
      <DiscoverContent />
    </Suspense>
  )
}

function readFiltersFromParams(p: URLSearchParams): { filters: Filters; q: string } {
  // Single 'year' from the 'know' flow → set both minYear and maxYear
  const singleYear = p.get('year') || ''
  return {
    q: p.get('q') || '',
    filters: {
      make:        p.get('make')        || '',
      model:       p.get('model')       || '',
      trim:        p.get('trim')        || '',
      condition:   p.get('condition')   || '',
      minYear:     p.get('minYear')     || singleYear,
      maxYear:     p.get('maxYear')     || singleYear,
      maxPrice:    p.get('maxPrice')    || '',
      maxMileage:  p.get('maxMileage')  || '',
      zipCode:     p.get('zipCode')     || '',
      radiusMiles: p.get('radius')      || '50',
    },
  }
}

function DiscoverContent() {
  const router = useRouter()
  const params = useSearchParams()
  const initial = readFiltersFromParams(params)

  const [filters, setFilters] = useState<Filters>(initial.filters)
  const [query, setQuery]     = useState(initial.q)
  const [listings, setListings] = useState<CarListing[]>([])
  const [count, setCount]       = useState(0)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [searched, setSearched] = useState(false)
  const didAutoSearch = useRef(false)

  // Taxonomy dropdown state — session-cached via lib/taxonomy
  const [makes,  setMakes]  = useState<TaxonomyItem[]>([])
  const [models, setModels] = useState<TaxonomyItem[]>([])
  const [trims,  setTrims]  = useState<TaxonomyItem[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [loadingTrims,  setLoadingTrims]  = useState(false)

  // Year dropdown bounds — derived from MarketCheck year facet for the current make/model
  const [yearOptions, setYearOptions] = useState<number[]>([])

  useEffect(() => { fetchMakes().then(setMakes) }, [])
  useEffect(() => {
    if (!filters.make) { setModels([]); setTrims([]); return }
    setLoadingModels(true)
    fetchModels(filters.make).then(m => { setModels(m); setLoadingModels(false) })
  }, [filters.make])
  useEffect(() => {
    if (!filters.make || !filters.model) { setTrims([]); return }
    setLoadingTrims(true)
    fetchTrims(filters.make, filters.model).then(t => { setTrims(t); setLoadingTrims(false) })
  }, [filters.make, filters.model])

  // Year facet bounded by current make/model (falls back to a sensible default range)
  useEffect(() => {
    fetchYears(filters.make, filters.model).then(items => {
      if (items.length === 0) {
        const max = new Date().getFullYear() + 1
        setYearOptions(Array.from({ length: 28 }, (_, i) => max - i))
        return
      }
      const years = items.map(i => parseInt(i.name)).filter(n => !isNaN(n)).sort((a, b) => b - a)
      setYearOptions(years)
    })
  }, [filters.make, filters.model])

  const runSearch = async (f: Filters, q: string) => {
    setLoading(true); setError(''); setSearched(false)
    try {
      const body: Record<string, unknown> = q.trim()
        ? { query: q.trim() }
        : { filters: {
              ...trimStrings(f),
              minYear:     f.minYear     ? parseInt(f.minYear)     : null,
              maxYear:     f.maxYear     ? parseInt(f.maxYear)     : null,
              maxPrice:    f.maxPrice    ? parseFloat(f.maxPrice)  : null,
              maxMileage:  f.maxMileage  ? parseInt(f.maxMileage)  : null,
              radiusMiles: f.radiusMiles ? parseInt(f.radiusMiles) : 50,
            } }
      const res = await fetch(`${API}/api/discovery/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error((err as { error?: string }).error || 'Search failed')
      }
      const data = await res.json()
      setListings(data.listings ?? [])
      setCount(data.count ?? 0)
      setSearched(true)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Search failed')
    } finally {
      setLoading(false)
    }
  }

  // Auto-search once if URL has any meaningful params
  useEffect(() => {
    if (didAutoSearch.current) return
    if (initial.q || initial.filters.make || initial.filters.zipCode) {
      didAutoSearch.current = true
      runSearch(initial.filters, initial.q)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault()
    const qs = new URLSearchParams()
    if (query.trim()) qs.set('q', query.trim())
    if (filters.make)        qs.set('make',       filters.make)
    if (filters.model)       qs.set('model',      filters.model)
    if (filters.trim)        qs.set('trim',       filters.trim)
    if (filters.condition)   qs.set('condition',  filters.condition)
    if (filters.minYear)     qs.set('minYear',    filters.minYear)
    if (filters.maxYear)     qs.set('maxYear',    filters.maxYear)
    if (filters.maxPrice)    qs.set('maxPrice',   filters.maxPrice)
    if (filters.maxMileage)  qs.set('maxMileage', filters.maxMileage)
    if (filters.zipCode)     qs.set('zipCode',    filters.zipCode)
    if (filters.radiusMiles) qs.set('radius',     filters.radiusMiles)
    router.replace(`/discover?${qs.toString()}`, { scroll: false })
    runSearch(filters, query)
  }

  const handleReset = () => {
    setFilters({
      make: '', model: '', trim: '', condition: '',
      minYear: '', maxYear: '', maxPrice: '', maxMileage: '',
      zipCode: filters.zipCode, radiusMiles: '50',
    })
    setQuery('')
  }

  // Removable filter chips for the page header.
  // Removing a chip clears that filter, updates the URL, and refires the search.
  const removeFilter = (patch: Partial<Filters> | { q?: string }) => {
    const nextFilters: Filters = { ...filters, ...patch } as Filters
    const nextQuery = 'q' in patch ? (patch.q ?? '') : query
    if ('q' in patch) setQuery(nextQuery)
    setFilters(nextFilters)
    const qs = new URLSearchParams()
    if (nextQuery.trim()) qs.set('q', nextQuery.trim())
    if (nextFilters.make)        qs.set('make',       nextFilters.make)
    if (nextFilters.model)       qs.set('model',      nextFilters.model)
    if (nextFilters.trim)        qs.set('trim',       nextFilters.trim)
    if (nextFilters.condition)   qs.set('condition',  nextFilters.condition)
    if (nextFilters.minYear)     qs.set('minYear',    nextFilters.minYear)
    if (nextFilters.maxYear)     qs.set('maxYear',    nextFilters.maxYear)
    if (nextFilters.maxPrice)    qs.set('maxPrice',   nextFilters.maxPrice)
    if (nextFilters.maxMileage)  qs.set('maxMileage', nextFilters.maxMileage)
    if (nextFilters.zipCode)     qs.set('zipCode',    nextFilters.zipCode)
    if (nextFilters.radiusMiles) qs.set('radius',     nextFilters.radiusMiles)
    router.replace(`/discover?${qs.toString()}`, { scroll: false })
    runSearch(nextFilters, nextQuery)
  }

  type Chip = { label: string; value: string; onRemove: () => void }
  const chips: Chip[] = [
    query.trim()       && { label: 'Search',    value: query.trim(),                       onRemove: () => removeFilter({ q: '' }) },
    filters.make       && { label: 'Make',      value: filters.make,                        onRemove: () => removeFilter({ make: '', model: '', trim: '' }) },
    filters.model      && { label: 'Model',     value: filters.model,                       onRemove: () => removeFilter({ model: '', trim: '' }) },
    filters.trim       && { label: 'Trim',      value: filters.trim,                        onRemove: () => removeFilter({ trim: '' }) },
    (filters.minYear || filters.maxYear) && {
      label: 'Year',
      value: filters.minYear && filters.maxYear && filters.minYear === filters.maxYear
        ? filters.minYear
        : `${filters.minYear || '?'}–${filters.maxYear || '?'}`,
      onRemove: () => removeFilter({ minYear: '', maxYear: '' }),
    },
    filters.condition  && { label: 'Condition', value: filters.condition,                   onRemove: () => removeFilter({ condition: '' }) },
    filters.maxPrice   && { label: 'Max $',     value: parseInt(filters.maxPrice).toLocaleString(), onRemove: () => removeFilter({ maxPrice: '' }) },
    filters.maxMileage && { label: 'Max mi',    value: parseInt(filters.maxMileage).toLocaleString(), onRemove: () => removeFilter({ maxMileage: '' }) },
    filters.zipCode    && { label: 'Zip',       value: filters.zipCode,                     onRemove: () => removeFilter({ zipCode: '' }) },
  ].filter(Boolean) as Chip[]

  return (
    <div className="page-bg">
      <Header solid />
      <main>
        <div className="wrap page-section">
          <Link href="/" className="page-back">← Back to home</Link>
          <div>
            <h1 className="page-title">Search results</h1>
            {searched && (
              <p className="page-sub">{count.toLocaleString()} matching listing{count !== 1 ? 's' : ''}</p>
            )}
            {chips.length > 0 && (
              <div className="chips">
                {chips.map((c, i) => (
                  <span key={`${c.label}-${i}`} className="chip">
                    <span className="lbl">{c.label}:</span>
                    <span>{c.value}</span>
                    <button
                      type="button"
                      className="x"
                      aria-label={`Remove ${c.label} filter`}
                      onClick={c.onRemove}
                    >×</button>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div style={{ height: 20 }} />

          <div className="results-layout">
            {/* Sidebar */}
            <aside>
              <form className="filters" onSubmit={handleApply}>
                <div className="ftitle">Filters</div>

                <div className="filter-group">
                  <label htmlFor="f-q">Search text</label>
                  <input
                    id="f-q"
                    placeholder="e.g. used SUV under $30k"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                  />
                </div>

                <div className="filter-group">
                  <label>Make</label>
                  <select
                    value={filters.make}
                    disabled={makes.length === 0}
                    onChange={e => setFilters(f => ({ ...f, make: e.target.value, model: '', trim: '' }))}
                  >
                    <option value="">{makes.length === 0 ? 'Loading…' : 'Any'}</option>
                    {[...makes].sort((a, b) => a.name.localeCompare(b.name)).map(m =>
                      <option key={m.name} value={m.name}>{m.name}</option>
                    )}
                  </select>
                </div>
                <div className="filter-group">
                  <label>Model</label>
                  <select
                    value={filters.model}
                    disabled={!filters.make || loadingModels}
                    onChange={e => setFilters(f => ({ ...f, model: e.target.value, trim: '' }))}
                  >
                    <option value="">
                      {!filters.make ? 'Pick make first'
                        : loadingModels ? 'Loading…'
                        : models.length === 0 ? 'No models'
                        : 'Any'}
                    </option>
                    {[...models].sort((a, b) => a.name.localeCompare(b.name)).map(m =>
                      <option key={m.name} value={m.name}>{m.name}</option>
                    )}
                  </select>
                </div>
                <div className="filter-group">
                  <label>Trim</label>
                  <select
                    value={filters.trim}
                    disabled={!filters.model || loadingTrims}
                    onChange={e => setFilters(f => ({ ...f, trim: e.target.value }))}
                  >
                    <option value="">
                      {!filters.model ? 'Pick model first'
                        : loadingTrims ? 'Loading…'
                        : trims.length === 0 ? 'Any trim'
                        : 'Any trim'}
                    </option>
                    {[...trims].sort((a, b) => a.name.localeCompare(b.name)).map(t =>
                      <option key={t.name} value={t.name}>{t.name}</option>
                    )}
                  </select>
                </div>

                <div className="filter-group">
                  <label>Year</label>
                  <div className="filter-row">
                    <select
                      value={filters.minYear}
                      onChange={e => {
                        const v = e.target.value
                        setFilters(f => {
                          const hi = parseInt(f.maxYear)
                          // If new min is higher than current max, raise max to match
                          return v && hi && parseInt(v) > hi
                            ? { ...f, minYear: v, maxYear: v }
                            : { ...f, minYear: v }
                        })
                      }}
                    >
                      <option value="">From</option>
                      {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <select
                      value={filters.maxYear}
                      onChange={e => {
                        const v = e.target.value
                        setFilters(f => {
                          const lo = parseInt(f.minYear)
                          return v && lo && parseInt(v) < lo
                            ? { ...f, minYear: v, maxYear: v }
                            : { ...f, maxYear: v }
                        })
                      }}
                    >
                      <option value="">To</option>
                      {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                </div>

                <div className="filter-group">
                  <div className="slider-head">
                    <span>Max price</span>
                    <span className="v">
                      {filters.maxPrice ? `$${parseInt(filters.maxPrice).toLocaleString()}` : 'No limit'}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="range"
                    min={0}
                    max={PRICE_MAX}
                    step={1000}
                    value={parseInt(filters.maxPrice) || 0}
                    onChange={e => {
                      const v = parseInt(e.target.value)
                      setFilters(f => ({ ...f, maxPrice: v === 0 ? '' : v.toString() }))
                    }}
                  />
                </div>

                <div className="filter-group">
                  <label>Max mileage</label>
                  <input inputMode="numeric" placeholder="e.g. 60000" value={filters.maxMileage}
                    onChange={e => setFilters(f => ({ ...f, maxMileage: e.target.value }))} />
                </div>

                <div className="filter-group">
                  <label>Condition</label>
                  <select value={filters.condition}
                    onChange={e => setFilters(f => ({ ...f, condition: e.target.value }))}>
                    <option value="">Any</option>
                    <option value="new">New</option>
                    <option value="used">Used</option>
                    <option value="cpo">Certified pre-owned</option>
                  </select>
                </div>

                <div className="filter-group">
                  <label>Zip code</label>
                  <input inputMode="numeric" placeholder="90210" value={filters.zipCode}
                    onChange={e => setFilters(f => ({ ...f, zipCode: e.target.value }))} />
                </div>
                <div className="filter-group">
                  <label>Radius</label>
                  <select value={filters.radiusMiles}
                    onChange={e => setFilters(f => ({ ...f, radiusMiles: e.target.value }))}>
                    <option value="25">25 mi</option>
                    <option value="50">50 mi</option>
                    <option value="100">100 mi</option>
                  </select>
                </div>

                <div className="frow-btns">
                  <button type="submit" className="btn btn-blue" disabled={loading}>
                    {loading ? '…' : 'Apply'}
                  </button>
                  <button type="button" className="btn btn-line" onClick={handleReset}>Reset</button>
                </div>
              </form>
            </aside>

            {/* Results */}
            <div>
              {loading && (
                <div className="results-empty">
                  <h3>Searching…</h3>
                  <p>Pulling the latest inventory from MarketCheck.</p>
                </div>
              )}
              {!loading && error && (
                <div className="results-empty">
                  <h3>{error}</h3>
                  <p>Try again or adjust your filters.</p>
                </div>
              )}
              {!loading && !error && searched && listings.length === 0 && (
                <div className="results-empty">
                  <h3>No matching listings</h3>
                  <p>Try widening your filters or a different zip code.</p>
                </div>
              )}
              {!loading && listings.length > 0 && (
                <div className="result-grid">
                  {listings.map(l => {
                    const cond = (l.condition ?? '').toLowerCase()
                    const condLabel = cond === 'new' ? 'New' : cond === 'cpo' ? 'Certified' : cond === 'used' ? 'Used' : null
                    // Only show mileage for non-new cars; new listings often have 0/null mileage that
                    // would otherwise read awkwardly ("New · 0 mi").
                    const showMileage = cond !== 'new' && l.mileage != null
                    return (
                      <Link
                        key={l.vin}
                        href={`/listings/${encodeURIComponent(l.vin)}`}
                        className="result-card"
                      >
                        <div className={`thumb ${l.imageUrl ? '' : 'placeholder'}`}>
                          {l.imageUrl && (
                            <img src={l.imageUrl} alt={`${l.year} ${l.make} ${l.model}`} />
                          )}
                        </div>
                        <div className="rc-body">
                          <div className="ymm">
                            {l.year} {l.make} {l.model}{l.trim ? ` ${l.trim}` : ''}
                          </div>
                          <div className="price">
                            {l.price != null ? `$${l.price.toLocaleString()}` : 'Price on request'}
                          </div>
                          <div className="meta">
                            {[
                              condLabel,
                              showMileage ? `${l.mileage!.toLocaleString()} mi` : null,
                              l.exteriorColor || null,
                            ].filter(Boolean).join(' · ')}
                          </div>
                          <div className="dealer">
                            {l.dealerName ?? 'Dealer'}
                            {l.dealerDistance != null ? ` · ${Math.round(l.dealerDistance)} mi away` : ''}
                          </div>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              )}
              {!searched && !loading && (
                <div className="results-empty">
                  <h3>Start your search</h3>
                  <p>Use the filters on the left, or type a quick description in “Search text”.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}
