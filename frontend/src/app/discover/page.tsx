'use client'

import { Suspense, useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { trimStrings } from '@/lib/trim'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

type CarListing = {
  vin: string | null
  year: number
  make: string
  model: string
  trim: string | null
  condition: string
  price: number | null
  mileage: number | null
  exteriorColor: string | null
  dealerId: string | null
  dealerName: string | null
  dealerPhone: string | null
  dealerAddress: string | null
  dealerDistance: number | null
  listingUrl: string | null
  imageUrl: string | null
  daysOnMarket: number | null
  source: string
}

type Alternative = {
  year: number
  make: string
  model: string
  reason: string
}

type Filters = {
  make: string
  model: string
  bodyType: string
  condition: string
  minYear: string
  maxYear: string
  minPrice: string
  maxPrice: string
  maxMileage: string
  zipCode: string
  radiusMiles: string
}

const defaultFilters: Filters = {
  make: '',
  model: '',
  bodyType: '',
  condition: 'used',
  minYear: '',
  maxYear: new Date().getFullYear().toString(),
  minPrice: '',
  maxPrice: '',
  maxMileage: '',
  zipCode: '',
  radiusMiles: '50',
}

const fmtPrice = (n: number | null) =>
  n && n > 0
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
    : 'Price N/A'

const fmtMileage = (n: number | null, condition: string) =>
  condition === 'new' ? 'New' : n && n > 0 ? new Intl.NumberFormat('en-US').format(n) + ' mi' : '—'

const listingKey = (l: CarListing) =>
  l.vin || `${l.year}-${l.make}-${l.model}-${l.dealerId}`

export default function DiscoverPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-950 flex items-center justify-center"><div className="w-6 h-6 border-2 border-green-500 border-t-transparent rounded-full animate-spin" /></div>}>
      <DiscoverContent />
    </Suspense>
  )
}

function DiscoverContent() {
  const searchParams  = useSearchParams()
  const initialQuery  = searchParams.get('q') ?? ''
  const didAutoSearch = useRef(false)

  const [mode, setMode]         = useState<'text' | 'filter'>('text')
  const [query, setQuery]       = useState(initialQuery)
  const [filters, setFilters]   = useState<Filters>(defaultFilters)
  const [listings, setListings] = useState<CarListing[]>([])
  const [count, setCount]       = useState(0)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [searched, setSearched] = useState(false)

  const [selectedVin, setSelectedVin]   = useState<string | null>(null)
  const [alternatives, setAlternatives] = useState<Alternative[]>([])
  const [altLoading, setAltLoading]     = useState(false)

  const setFilter = (key: keyof Filters, val: string) =>
    setFilters(f => ({ ...f, [key]: val }))

  // Auto-trigger text search when arriving from landing page with ?q=
  useEffect(() => {
    if (initialQuery && !didAutoSearch.current) {
      didAutoSearch.current = true
      runSearch(initialQuery)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const runSearch = async (textQuery: string) => {
    setLoading(true)
    setError('')
    setListings([])
    setCount(0)
    setSearched(false)
    setSelectedVin(null)
    setAlternatives([])
    try {
      const res = await fetch(`${API_URL}/api/discovery/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: textQuery.trim() }),
      })
      if (!res.ok) throw new Error('Search failed')
      const data = await res.json()
      setListings(data.listings ?? [])
      setCount(data.count ?? 0)
      setSearched(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Search failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setListings([])
    setCount(0)
    setSearched(false)
    setSelectedVin(null)
    setAlternatives([])

    try {
      const body: Record<string, unknown> =
        mode === 'text'
          ? { query: query.trim() }
          : {
              filters: {
                ...trimStrings(filters),
                minYear:     filters.minYear     ? parseInt(filters.minYear)     : null,
                maxYear:     filters.maxYear     ? parseInt(filters.maxYear)     : null,
                minPrice:    filters.minPrice    ? parseFloat(filters.minPrice)  : null,
                maxPrice:    filters.maxPrice    ? parseFloat(filters.maxPrice)  : null,
                maxMileage:  filters.maxMileage  ? parseInt(filters.maxMileage)  : null,
                radiusMiles: parseInt(filters.radiusMiles),
              },
            }

      const res = await fetch(`${API_URL}/api/discovery/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Search failed')
      }

      const data = await res.json()
      setListings(data.listings ?? [])
      setCount(data.count ?? 0)
      setSearched(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Search failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleSelectListing = async (listing: CarListing) => {
    const key = listingKey(listing)
    if (selectedVin === key) {
      setSelectedVin(null)
      setAlternatives([])
      return
    }
    setSelectedVin(key)
    setAltLoading(true)
    setAlternatives([])

    try {
      const params = new URLSearchParams({
        vin:       listing.vin       ?? '',
        zip:       (filters.zipCode  ?? '').trim(),
        make:      listing.make      ?? '',
        model:     listing.model     ?? '',
        year:      listing.year?.toString() ?? '',
        condition: listing.condition ?? 'used',
        price:     listing.price?.toString() ?? '0',
      })
      const res = await fetch(`${API_URL}/api/discovery/alternatives?${params}`)
      if (!res.ok) throw new Error('Failed to load alternatives')
      const data = await res.json()
      setAlternatives(data.alternatives ?? [])
    } catch {
      setAlternatives([])
    } finally {
      setAltLoading(false)
    }
  }

  const intakeUrl = (listing: CarListing) => {
    const p = new URLSearchParams({
      make:      listing.make      ?? '',
      model:     listing.model     ?? '',
      year:      listing.year?.toString() ?? '',
      condition: listing.condition ?? 'used',
      listingSource: 'marketcheck',
    })
    if (listing.vin) p.set('vin', listing.vin)
    return `/intake?${p}`
  }

  const inputClass =
    'w-full border border-gray-200 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-green-500 text-gray-800 text-sm bg-white'
  const labelClass =
    'block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wide'

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-gray-900 text-white py-12 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <Link href="/" className="text-green-400 text-sm mb-5 inline-block hover:underline">
            ← Back to Home
          </Link>
          <h1 className="text-4xl font-bold mb-3">Find Your Next Car</h1>
          <p className="text-gray-300 text-lg">
            Search real dealer inventory near you — then get your full negotiation package.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10">

        {/* Mode toggle */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setMode('text')}
            className={`px-5 py-2.5 rounded-lg font-medium text-sm transition-colors ${
              mode === 'text'
                ? 'bg-gray-900 text-white'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300'
            }`}
          >
            Describe what you want
          </button>
          <button
            onClick={() => setMode('filter')}
            className={`px-5 py-2.5 rounded-lg font-medium text-sm transition-colors ${
              mode === 'filter'
                ? 'bg-gray-900 text-white'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300'
            }`}
          >
            Filter by specs
          </button>
        </div>

        {/* Search form */}
        <form
          onSubmit={handleSearch}
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-8"
        >
          {mode === 'text' ? (
            <div className="space-y-3">
              <label className={labelClass}>Describe the car you want</label>
              <input
                className={inputClass}
                placeholder="e.g. used SUV under $25k, under 80k miles, near 75034"
                value={query}
                onChange={e => setQuery(e.target.value)}
                required
              />
              <p className="text-xs text-gray-400">
                Include your zip code for local results. Example: &quot;2020 Toyota RAV4 under $28k near 90210&quot;
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Make</label>
                <input className={inputClass} placeholder="Toyota" value={filters.make}
                  onChange={e => setFilter('make', e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Model</label>
                <input className={inputClass} placeholder="RAV4" value={filters.model}
                  onChange={e => setFilter('model', e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Body Type</label>
                <select className={inputClass} value={filters.bodyType}
                  onChange={e => setFilter('bodyType', e.target.value)}>
                  <option value="">Any</option>
                  <option value="suv">SUV</option>
                  <option value="sedan">Sedan</option>
                  <option value="truck">Truck</option>
                  <option value="minivan">Minivan</option>
                  <option value="coupe">Coupe</option>
                  <option value="hatchback">Hatchback</option>
                  <option value="convertible">Convertible</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Condition</label>
                <select className={inputClass} value={filters.condition}
                  onChange={e => setFilter('condition', e.target.value)}>
                  <option value="">Any</option>
                  <option value="new">New</option>
                  <option value="used">Used</option>
                  <option value="cpo">CPO</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Min Year</label>
                <input className={inputClass} type="number" placeholder="2018" value={filters.minYear}
                  onChange={e => setFilter('minYear', e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Max Year</label>
                <input className={inputClass} type="number" placeholder="2025" value={filters.maxYear}
                  onChange={e => setFilter('maxYear', e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Min Price ($)</label>
                <input className={inputClass} type="number" placeholder="10000" value={filters.minPrice}
                  onChange={e => setFilter('minPrice', e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Max Price ($)</label>
                <input className={inputClass} type="number" placeholder="35000" value={filters.maxPrice}
                  onChange={e => setFilter('maxPrice', e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Max Mileage</label>
                <input className={inputClass} type="number" placeholder="100000" value={filters.maxMileage}
                  onChange={e => setFilter('maxMileage', e.target.value)} />
              </div>
              <div>
                <label className={labelClass}>Zip Code *</label>
                <input className={inputClass} placeholder="75034" value={filters.zipCode}
                  onChange={e => setFilter('zipCode', e.target.value)} required />
              </div>
              <div>
                <label className={labelClass}>Radius</label>
                <select className={inputClass} value={filters.radiusMiles}
                  onChange={e => setFilter('radiusMiles', e.target.value)}>
                  <option value="25">25 miles</option>
                  <option value="50">50 miles</option>
                  <option value="100">100 miles</option>
                </select>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-5 w-full bg-green-500 hover:bg-green-400 disabled:bg-green-300 text-white font-bold py-3.5 rounded-xl transition-colors"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Searching inventory…
              </span>
            ) : (
              'Search Cars →'
            )}
          </button>
        </form>

        {/* Error */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm mb-6">
            {error}
          </div>
        )}

        {/* No results */}
        {searched && listings.length === 0 && !error && (
          <div className="text-center py-16 text-gray-500">
            <p className="text-lg font-medium mb-2">No listings found</p>
            <p className="text-sm">
              Try widening your search — increase the radius, raise the max price, or remove some filters.
            </p>
          </div>
        )}

        {/* Results */}
        {listings.length > 0 && (
          <div>
            <p className="text-sm text-gray-500 mb-5">
              {count.toLocaleString()} listing{count !== 1 ? 's' : ''} found
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
              {listings.map(listing => {
                const key      = listingKey(listing)
                const selected = selectedVin === key
                return (
                  <div
                    key={key}
                    className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all ${
                      selected
                        ? 'border-green-400 ring-2 ring-green-100'
                        : 'border-gray-100 hover:border-gray-200'
                    }`}
                  >
                    {/* Photo */}
                    <div className="relative h-40 bg-gray-100 overflow-hidden">
                      {listing.imageUrl ? (
                        <img
                          src={listing.imageUrl}
                          alt={`${listing.year} ${listing.make} ${listing.model}`}
                          className="w-full h-full object-cover"
                          onError={e => {
                            ;(e.target as HTMLImageElement).style.display = 'none'
                          }}
                        />
                      ) : (
                        <div className="flex items-center justify-center h-full text-gray-300 text-sm">
                          No photo
                        </div>
                      )}

                      {/* Condition badge */}
                      <div className="absolute top-2 left-2">
                        <span
                          className={`text-xs font-bold px-2 py-1 rounded ${
                            listing.condition === 'new'
                              ? 'bg-blue-500 text-white'
                              : listing.condition === 'cpo'
                              ? 'bg-purple-500 text-white'
                              : 'bg-gray-700 text-white'
                          }`}
                        >
                          {(listing.condition ?? 'used').toUpperCase()}
                        </span>
                      </div>

                      {/* Days on lot */}
                      {listing.daysOnMarket != null && listing.daysOnMarket > 0 && (
                        <div className="absolute top-2 right-2">
                          <span className="text-xs bg-black/50 text-white px-2 py-1 rounded">
                            {listing.daysOnMarket}d on lot
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Card body */}
                    <div className="p-4">
                      <h3 className="font-bold text-gray-900 text-sm leading-tight">
                        {listing.year} {listing.make} {listing.model}
                        {listing.trim && (
                          <span className="font-normal text-gray-500"> {listing.trim}</span>
                        )}
                      </h3>
                      <p className="text-xl font-bold text-gray-900 my-2">
                        {fmtPrice(listing.price)}
                      </p>
                      <p className="text-sm text-gray-500 mb-1">
                        {fmtMileage(listing.mileage, listing.condition)}
                      </p>
                      {listing.dealerName && (
                        <p className="text-xs text-gray-400 truncate">{listing.dealerName}</p>
                      )}

                      <div className="flex gap-2 mt-4">
                        <button
                          onClick={() => handleSelectListing(listing)}
                          className="flex-1 text-xs border border-gray-200 hover:bg-gray-50 text-gray-600 py-2 rounded-lg transition-colors"
                        >
                          {selected ? 'Hide' : 'Alternatives'}
                        </button>
                        <Link
                          href={intakeUrl(listing)}
                          className="flex-1 text-xs bg-green-500 hover:bg-green-400 text-white font-bold py-2 rounded-lg text-center transition-colors"
                        >
                          Negotiate →
                        </Link>
                      </div>
                    </div>

                    {/* Alternatives panel */}
                    {selected && (
                      <div className="border-t border-amber-100 bg-amber-50 p-4">
                        <p className="text-xs font-bold text-amber-700 mb-2">
                          Before you proceed — consider these alternatives:
                        </p>
                        {altLoading ? (
                          <div className="flex items-center gap-2 text-xs text-gray-500">
                            <span className="w-3 h-3 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                            Analyzing…
                          </div>
                        ) : alternatives.length === 0 ? (
                          <p className="text-xs text-gray-400">
                            No alternatives to show for this vehicle.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {alternatives.map((alt, i) => (
                              <div key={i} className="bg-white rounded-lg p-3 text-xs shadow-sm">
                                <p className="font-bold text-gray-800">
                                  {alt.year} {alt.make} {alt.model}
                                </p>
                                <p className="text-gray-500 mt-0.5 leading-relaxed">
                                  {alt.reason}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
