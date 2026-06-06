/* eslint-disable @next/next/no-img-element */
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import PricingModal, { ModalCar } from '@/components/PricingModal'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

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

type ListingDetail = {
  listing: CarListing
  specs:   Record<string, unknown>
}

const str = (v: unknown): string | null => {
  if (v == null) return null
  if (typeof v === 'string') return v.trim() || null
  if (typeof v === 'number') return v.toString()
  return null
}
const num = (v: unknown): number | null => {
  if (v == null) return null
  if (typeof v === 'number') return v
  if (typeof v === 'string' && v.trim() && !isNaN(+v)) return +v
  return null
}
const pickFirst = <T,>(specs: Record<string, unknown>, keys: string[], coerce: (v: unknown) => T | null): T | null => {
  for (const k of keys) {
    const v = coerce(specs[k])
    if (v != null) return v
  }
  return null
}

export default function ListingPage({ params }: { params: { vin: string } }) {
  const { vin } = params
  const [detail, setDetail] = useState<ListingDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')
  const [modalOpen, setModalOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError('')
    fetch(`${API}/api/listings/${encodeURIComponent(vin)}`)
      .then(async res => {
        if (cancelled) return
        if (res.status === 404) { setError('not_found'); setLoading(false); return }
        if (!res.ok) { setError('failed'); setLoading(false); return }
        const data = await res.json() as ListingDetail
        setDetail(data)
        setLoading(false)
      })
      .catch(() => { if (!cancelled) { setError('failed'); setLoading(false) } })
    return () => { cancelled = true }
  }, [vin])

  if (loading) {
    return (
      <div className="page-bg">
        <Header solid />
        <main><div className="wrap page-section"><p style={{ color: 'var(--ink-2)' }}>Loading listing…</p></div></main>
        <Footer />
      </div>
    )
  }
  if (error === 'not_found' || !detail) {
    return (
      <div className="page-bg">
        <Header solid />
        <main>
          <div className="wrap page-section">
            <Link href="/discover" className="page-back">← Back to results</Link>
            <div className="results-empty" style={{ marginTop: 18 }}>
              <h3>Listing not found</h3>
              <p>This car may have just sold or was pulled from the market. Try another search.</p>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    )
  }
  if (error) {
    return (
      <div className="page-bg">
        <Header solid />
        <main>
          <div className="wrap page-section">
            <div className="results-empty"><h3>Couldn’t load this listing</h3><p>Please try again.</p></div>
          </div>
        </main>
        <Footer />
      </div>
    )
  }

  const l = detail.listing
  const s = detail.specs ?? {}

  // Pull common NeoVIN fields defensively (field names vary across responses)
  const msrp        = pickFirst(s, ['msrp', 'msrp_amount'], num)
  const engine      = pickFirst(s, ['engine', 'engine_size'], str)
  const transmission= pickFirst(s, ['transmission', 'transmission_type'], str)
  const drivetrain  = pickFirst(s, ['drivetrain', 'drive_train', 'drive'], str)
  const fuelType    = pickFirst(s, ['fuel_type', 'fuel'], str)
  const cylinders   = pickFirst(s, ['cylinders', 'engine_cylinders'], num)
  const doors       = pickFirst(s, ['doors', 'num_doors'], num)
  const mpgCity     = pickFirst(s, ['mpg_city', 'city_mpg', 'fuel_economy_city'], num)
  const mpgHwy      = pickFirst(s, ['mpg_highway', 'highway_mpg', 'fuel_economy_highway'], num)
  const intColor    = pickFirst(s, ['interior_color', 'int_color', 'std_int_color'], str)
  const bodyType    = pickFirst(s, ['body_type', 'body_style'], str)
  const featuresRaw = s['high_value_features']
  const features = Array.isArray(featuresRaw)
    ? featuresRaw
        .map(f => typeof f === 'string' ? f : (f && typeof f === 'object' ? str((f as Record<string, unknown>).description ?? (f as Record<string, unknown>).name) : null))
        .filter((x): x is string => !!x)
        .slice(0, 18)
    : []

  const savings = msrp && l.price ? msrp - l.price : null

  const car: ModalCar = {
    year: l.year, make: l.make, model: l.model, trim: l.trim,
    vin: l.vin, listingSource: l.source ?? 'marketcheck',
  }

  return (
    <div className="page-bg">
      <Header solid />
      <main>
        <div className="wrap page-section">
          <Link href="/discover" className="page-back">← Back to results</Link>

          {/* Hero */}
          <div className="listing-hero">
            <div className={`listing-image ${l.imageUrl ? '' : 'placeholder'}`}>
              {l.imageUrl && <img src={l.imageUrl} alt={`${l.year} ${l.make} ${l.model}`} />}
            </div>
            <div className="listing-summary">
              <div className="eyebrow">{l.condition ?? 'Listing'} · {l.source ?? 'MarketCheck'}</div>
              <div className="ymmt">{l.year} {l.make} {l.model}{l.trim ? ` ${l.trim}` : ''}</div>
              <div className="price-line">
                <span className="price">{l.price != null ? `$${l.price.toLocaleString()}` : 'Price on request'}</span>
                {msrp != null && <span className="msrp">MSRP ${msrp.toLocaleString()}</span>}
                {savings != null && savings > 0 && <span className="savings">${savings.toLocaleString()} under MSRP</span>}
              </div>
              <div className="quick">
                {l.mileage != null && <div className="qi"><label>Mileage</label><span>{l.mileage.toLocaleString()} mi</span></div>}
                {l.exteriorColor && <div className="qi"><label>Exterior</label><span>{l.exteriorColor}</span></div>}
                {intColor && <div className="qi"><label>Interior</label><span>{intColor}</span></div>}
                {l.daysOnMarket != null && <div className="qi"><label>Days listed</label><span>{l.daysOnMarket}</span></div>}
                {bodyType && <div className="qi"><label>Body</label><span>{bodyType}</span></div>}
                <div className="qi"><label>VIN</label><span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13 }}>{l.vin}</span></div>
              </div>
              <div className="cta-row">
                <button type="button" className="btn btn-blue wide" onClick={() => setModalOpen(true)}>
                  Build my emails — $50 →
                </button>
                {l.listingUrl && (
                  <a href={l.listingUrl} target="_blank" rel="noopener noreferrer" className="btn btn-line wide" style={{ justifyContent: 'center' }}>
                    View original listing ↗
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Specs */}
          {(engine || transmission || drivetrain || fuelType || cylinders != null || doors != null || mpgCity != null || mpgHwy != null) && (
            <section className="detail-section">
              <h2>Specifications</h2>
              <div className="spec-grid">
                {engine        && <div className="spec"><label>Engine</label><span>{engine}</span></div>}
                {transmission  && <div className="spec"><label>Transmission</label><span>{transmission}</span></div>}
                {drivetrain    && <div className="spec"><label>Drivetrain</label><span>{drivetrain}</span></div>}
                {fuelType      && <div className="spec"><label>Fuel type</label><span>{fuelType}</span></div>}
                {cylinders != null && <div className="spec"><label>Cylinders</label><span>{cylinders}</span></div>}
                {doors     != null && <div className="spec"><label>Doors</label><span>{doors}</span></div>}
                {mpgCity   != null && <div className="spec"><label>MPG city</label><span>{mpgCity}</span></div>}
                {mpgHwy    != null && <div className="spec"><label>MPG highway</label><span>{mpgHwy}</span></div>}
              </div>
            </section>
          )}

          {/* Features */}
          {features.length > 0 && (
            <section className="detail-section">
              <h2>Notable features</h2>
              <div className="feature-list">
                {features.map(f => <span key={f} className="feat">{f}</span>)}
              </div>
            </section>
          )}

          {/* Dealer */}
          {l.dealerName && (
            <section className="detail-section">
              <h2>Listed by</h2>
              <div className="dealer-card">
                <div>
                  <div className="dname">{l.dealerName}</div>
                  {l.dealerAddress && <div className="daddr">{l.dealerAddress}</div>}
                  {l.dealerPhone   && <div className="dphone">{l.dealerPhone}</div>}
                  {l.dealerDistance != null && (
                    <div className="daddr" style={{ marginTop: 8, fontWeight: 700, color: 'var(--ink)' }}>
                      {Math.round(l.dealerDistance)} mi away
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
                  {l.dealerWebsite && (
                    <a href={l.dealerWebsite} target="_blank" rel="noopener noreferrer" className="dlink">
                      Visit dealer site ↗
                    </a>
                  )}
                  {l.dealerAddress && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.dealerName + ' ' + l.dealerAddress)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="dlink"
                    >
                      Open in Maps ↗
                    </a>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Bottom CTA */}
          <section className="detail-section" style={{ textAlign: 'center', background: 'var(--blue-soft)', borderColor: '#c8d8ff' }}>
            <h2 style={{ marginBottom: 6 }}>Ready to negotiate?</h2>
            <p style={{ color: 'var(--ink-2)', maxWidth: '36em', margin: '0 auto 16px' }}>
              For $50, we&apos;ll research current pricing and incentives near you and write the exact emails to send dealers
              — including this one.
            </p>
            <button type="button" className="btn btn-blue" onClick={() => setModalOpen(true)}>
              Build my emails — $50 →
            </button>
          </section>
        </div>
      </main>
      <Footer />
      <PricingModal open={modalOpen} onClose={() => setModalOpen(false)} car={car} />
    </div>
  )
}
