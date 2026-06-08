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
  msrp: number | null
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
  priceReadLabel: string | null
  priceReadTone: 'over' | 'fair' | 'under' | null
  priceReadDelta: number | null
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

type SortMode = 'read' | 'price-asc' | 'price-desc' | 'distance' | 'newest'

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
  const [sort, setSort]         = useState<SortMode>('read')
  const didAutoSearch = useRef(false)

  const [makes,  setMakes]  = useState<TaxonomyItem[]>([])
  const [models, setModels] = useState<TaxonomyItem[]>([])
  const [trims,  setTrims]  = useState<TaxonomyItem[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [loadingTrims,  setLoadingTrims]  = useState(false)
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

  useEffect(() => {
    if (didAutoSearch.current) return
    if (initial.q || initial.filters.make || initial.filters.zipCode) {
      didAutoSearch.current = true
      runSearch(initial.filters, initial.q)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Mobile bottom-sheet open/close — adds `filters-open` to <body> per handoff.
  const [sheetOpen, setSheetOpen] = useState(false)
  useEffect(() => {
    const cls = 'filters-open'
    if (sheetOpen) document.body.classList.add(cls); else document.body.classList.remove(cls)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSheetOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.classList.remove(cls)
      document.removeEventListener('keydown', onKey)
    }
  }, [sheetOpen])

  const handleApply = (e?: React.FormEvent) => {
    e?.preventDefault()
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
    setSheetOpen(false)
  }

  const handleReset = () => {
    setFilters({
      make: '', model: '', trim: '', condition: '',
      minYear: '', maxYear: '', maxPrice: '', maxMileage: '',
      zipCode: filters.zipCode, radiusMiles: '50',
    })
    setQuery('')
  }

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

  // Apply client-side sort to whatever the backend returned. "Best price read" floats
  // under-market and fair listings to the top; over-MSRP sinks.
  const sortedListings = (() => {
    const arr = [...listings]
    const readRank = (t: string | null) => t === 'under' ? 0 : t === 'fair' ? 1 : t === 'over' ? 2 : 3
    switch (sort) {
      case 'price-asc':  return arr.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
      case 'price-desc': return arr.sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity))
      case 'distance':   return arr.sort((a, b) => (a.dealerDistance ?? Infinity) - (b.dealerDistance ?? Infinity))
      case 'newest':     return arr.sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
      case 'read':       return arr.sort((a, b) => readRank(a.priceReadTone) - readRank(b.priceReadTone))
      default:           return arr
    }
  })()

  // Compose the headline from the active filters (kept on one line, per handoff)
  const heroTitle = (() => {
    const parts: string[] = []
    if (filters.minYear && filters.maxYear && filters.minYear === filters.maxYear) parts.push(filters.minYear)
    if (filters.make) parts.push(filters.make)
    if (filters.model) parts.push(filters.model)
    if (filters.trim) parts.push(filters.trim)
    if (parts.length === 0) parts.push('All vehicles')
    if (filters.zipCode) parts.push(`near ${filters.zipCode}`)
    return parts.join(' ')
  })()

  const sheetClose = () => setSheetOpen(false)

  // The filter form is rendered once and shared by both desktop rail and mobile sheet.
  const filterForm = (
    <form className="filters" onSubmit={handleApply}>
      <span className="grabber" />
      <div className="filters-head">
        <h2>Filters</h2>
        <div className="fh-right">
          <button type="button" className="clear" onClick={handleReset}>Clear all</button>
          <button type="button" className="fclose" aria-label="Close filters" onClick={sheetClose}>✕</button>
        </div>
      </div>

      <div className="filter-group">
        <div className="flabel">Search text</div>
        <input placeholder="e.g. used SUV under $30k"
               value={query} onChange={e => setQuery(e.target.value)} />
      </div>
      <div className="filter-group">
        <div className="flabel">Make</div>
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
        <div className="flabel">Model</div>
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
        <div className="flabel">Trim</div>
        <select
          value={filters.trim}
          disabled={!filters.model || loadingTrims}
          onChange={e => setFilters(f => ({ ...f, trim: e.target.value }))}
        >
          <option value="">
            {!filters.model ? 'Pick model first'
              : loadingTrims ? 'Loading…'
              : 'Any trim'}
          </option>
          {[...trims].sort((a, b) => a.name.localeCompare(b.name)).map(t =>
            <option key={t.name} value={t.name}>{t.name}</option>
          )}
        </select>
      </div>

      <div className="fdiv" />

      <div className="filter-group">
        <div className="flabel">Year</div>
        <div className="filter-row">
          <select
            value={filters.minYear}
            onChange={e => {
              const v = e.target.value
              setFilters(f => {
                const hi = parseInt(f.maxYear)
                return v && hi && parseInt(v) > hi ? { ...f, minYear: v, maxYear: v } : { ...f, minYear: v }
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
                return v && lo && parseInt(v) < lo ? { ...f, minYear: v, maxYear: v } : { ...f, maxYear: v }
              })
            }}
          >
            <option value="">To</option>
            {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      <div className="filter-group">
        <div className="flabel">
          <span>Max price</span>
          <span className="val">{filters.maxPrice ? `$${parseInt(filters.maxPrice).toLocaleString()}` : 'No limit'}</span>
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
        <div className="flabel">Max mileage</div>
        <input inputMode="numeric" placeholder="e.g. 60000" value={filters.maxMileage}
               onChange={e => setFilters(f => ({ ...f, maxMileage: e.target.value }))} />
      </div>

      <div className="filter-group">
        <div className="flabel">Condition</div>
        <select value={filters.condition}
                onChange={e => setFilters(f => ({ ...f, condition: e.target.value }))}>
          <option value="">Any</option>
          <option value="new">New</option>
          <option value="used">Used</option>
          <option value="cpo">Certified pre-owned</option>
        </select>
      </div>

      <div className="filter-group">
        <div className="flabel">Zip code</div>
        <input inputMode="numeric" placeholder="90210" value={filters.zipCode}
               onChange={e => setFilters(f => ({ ...f, zipCode: e.target.value }))} />
      </div>
      <div className="filter-group">
        <div className="flabel">Radius</div>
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
      </div>
      {/* Sticky footer button shown only inside the mobile sheet */}
      <button type="button" className="filters-apply" onClick={() => handleApply()}>
        {loading ? 'Searching…' : searched ? `Show ${count.toLocaleString()} result${count !== 1 ? 's' : ''}` : 'Apply filters'}
      </button>
    </form>
  )

  return (
    <div className="page-bg">
      <Header solid />
      <main>
        <div className="wrap search-head">
          <Link href="/" className="page-back">← Back to home</Link>
          <div className="head-row">
            <div className="hcol">
              <h1>{heroTitle}</h1>
              <p className="count">
                {searched
                  ? <><b>{count.toLocaleString()}</b> matching listing{count !== 1 ? 's' : ''} · sorted by {sortLabel(sort)}</>
                  : 'Set your filters to start searching.'}
              </p>
            </div>
            <div className="controls">
              <button
                type="button"
                className="filters-toggle"
                aria-label="Open filters"
                onClick={() => setSheetOpen(true)}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M2 4h12M5 8h6M7 12h2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                </svg>
                Filters
              </button>
              <div className="sort">
                <label htmlFor="sortsel">Sort</label>
                <select id="sortsel" value={sort} onChange={e => setSort(e.target.value as SortMode)}>
                  <option value="read">Best price read</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                  <option value="distance">Distance: nearest</option>
                  <option value="newest">Newest listings</option>
                </select>
              </div>
            </div>
          </div>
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

        <div className="wrap">
          <div className="results-layout">
            <aside className="filters-shell">{filterForm}</aside>

            <main className="results-col">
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
              {!loading && sortedListings.length > 0 && (
                <div className="results">
                  {sortedListings.map(l => <ListingCard key={l.vin} l={l} />)}
                </div>
              )}
              {!searched && !loading && (
                <div className="results-empty">
                  <h3>Start your search</h3>
                  <p>Use the filters on the left, or type a quick description in “Search text”.</p>
                </div>
              )}
            </main>
          </div>
        </div>
      </main>

      <div className="fbackdrop" onClick={sheetClose} />
      <Footer />
    </div>
  )
}

function sortLabel(s: SortMode): string {
  switch (s) {
    case 'price-asc':  return 'price (low to high)'
    case 'price-desc': return 'price (high to low)'
    case 'distance':   return 'distance'
    case 'newest':     return 'newest listings'
    case 'read':
    default:           return 'best price read'
  }
}

function ListingCard({ l }: { l: CarListing }) {
  const cond  = (l.condition ?? '').toLowerCase()
  const condLabel =
    cond === 'new' ? 'New' :
    cond === 'cpo' ? 'Certified' :
    cond === 'used' ? 'Used' : null
  const condClass = cond === 'new' ? 'new' : ''
  const dist = l.dealerDistance != null ? `${Math.round(l.dealerDistance)} mi` : ''
  return (
    <Link href={`/listings/${encodeURIComponent(l.vin)}`} className="lcard">
      <div className="photo">
        {l.imageUrl
          ? <img src={l.imageUrl} alt={`${l.year} ${l.make} ${l.model}`} />
          : <span className="ghost" />}
        {condLabel && <span className={`pin ${condClass}`}>{condLabel}</span>}
        <span className="ph-tag">Listing photo</span>
      </div>
      <div className="lbody">
        <h3>{l.year} {l.make} {l.model}{l.trim ? ` ${l.trim}` : ''}</h3>
        <div className="priceline">
          <span className="price">{l.price != null ? `$${l.price.toLocaleString()}` : 'Price on request'}</span>
          {l.msrp != null && <span className="msrp">MSRP ${l.msrp.toLocaleString()}</span>}
        </div>
        {l.priceReadTone && l.priceReadLabel && (
          <span className={`read ${l.priceReadTone}`}>
            <span className="dot" />{l.priceReadLabel}
          </span>
        )}
        <div className="dealer">
          <span className="dname">{l.dealerName ?? 'Dealer'}</span>
          {dist && <span className="dist">{dist}</span>}
        </div>
        <span className="view">View listing →</span>
      </div>
    </Link>
  )
}
