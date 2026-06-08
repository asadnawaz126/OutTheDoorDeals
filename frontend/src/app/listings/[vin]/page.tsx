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

const usd = (n: number) => `$${Math.round(n).toLocaleString()}`

// MarketCheck ships dealer websites as bare domains ("toyotaofmckinney.com").
// Without a scheme the browser treats it as a relative URL.
const externalUrl = (raw: string | null): string | null => {
  if (!raw) return null
  const v = raw.trim()
  if (!v) return null
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

export default function ListingPage({ params }: { params: { vin: string } }) {
  const { vin } = params
  const [detail, setDetail] = useState<ListingDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [activeThumb, setActiveThumb] = useState(0)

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
        <main><div className="listing-wrap page-section"><p style={{ color: 'var(--ink-2)' }}>Loading listing…</p></div></main>
        <Footer />
      </div>
    )
  }
  if (error === 'not_found' || !detail) {
    return (
      <div className="page-bg">
        <Header solid />
        <main>
          <div className="listing-wrap page-section">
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
          <div className="listing-wrap page-section">
            <div className="results-empty"><h3>Couldn’t load this listing</h3><p>Please try again.</p></div>
          </div>
        </main>
        <Footer />
      </div>
    )
  }

  const l = detail.listing
  const s = detail.specs ?? {}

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
  const stockNum    = pickFirst(s, ['stock_no', 'stock_number'], str)
  const seating     = pickFirst(s, ['standard_seating', 'std_seating', 'seating'], num)
  const featuresRaw = s['high_value_features']
  const features = Array.isArray(featuresRaw)
    ? featuresRaw
        .map(f => typeof f === 'string' ? f : (f && typeof f === 'object' ? str((f as Record<string, unknown>).description ?? (f as Record<string, unknown>).name) : null))
        .filter((x): x is string => !!x)
        .slice(0, 18)
    : []

  // Price read banner copy — keeps the brand voice on the detail page.
  const readCopy = (() => {
    if (!l.priceReadTone || !l.priceReadLabel) return null
    if (l.priceReadTone === 'over') {
      const days = l.daysOnMarket
      const tail = days && days > 21
        ? "That gap is exactly what your emails are built to close — before you ever walk in."
        : "That gap is exactly what your emails are built to close."
      return { tone: 'over', html: <>This listing is <b>{l.priceReadLabel}</b>. {tail}</> }
    }
    if (l.priceReadTone === 'under') {
      return { tone: 'under', html: <>Priced <b>{l.priceReadLabel}</b>. Good starting point — your emails go after the rest.</> }
    }
    return { tone: 'fair', html: <>Sticker is <b>{l.priceReadLabel.toLowerCase()}</b>. There&apos;s still room — your emails work the OTD number, not the MSRP.</> }
  })()

  const car: ModalCar = {
    year: l.year, make: l.make, model: l.model, trim: l.trim,
    vin: l.vin, listingSource: l.source ?? 'marketcheck',
  }

  const condUpper = (l.condition ?? 'used').toUpperCase()
  const sourceUpper = (l.source ?? 'marketcheck').toUpperCase()

  return (
    <div className="page-bg">
      <Header solid />
      <main>
        <div className="listing-wrap" style={{ paddingTop: 30 }}>
          <Link href="/discover" className="page-back">← Back to results</Link>

          {/* Top: gallery + sticky deal card */}
          <div className="listing-top">
            {/* Gallery */}
            <div className="gallery">
              <div className="hero-photo">
                {l.imageUrl
                  ? <img src={l.imageUrl} alt={`${l.year} ${l.make} ${l.model}`} />
                  : <span className="ghost" />}
                {l.condition && <span className="pin">{l.condition}</span>}
                <span className="ph-tag">Listing photo</span>
              </div>
              <div className="thumbs">
                {[0, 1, 2, 3].map(i => (
                  <button
                    key={i}
                    type="button"
                    className={`thumb${i === activeThumb ? ' active' : ''}`}
                    aria-pressed={i === activeThumb}
                    onClick={() => setActiveThumb(i)}
                  >
                    {l.imageUrl && i === 0
                      ? <img src={l.imageUrl} alt="" />
                      : <span className="g" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Deal card */}
            <div className="deal-card">
              <div className="deal-in">
                <div className="src-chip">
                  <span className="d" />{condUpper} · via {sourceUpper}
                </div>
                <h1>{l.year} {l.make} {l.model}{l.trim ? ` ${l.trim}` : ''}</h1>
                <div className="pricewrap">
                  <span className="bigprice">{l.price != null ? `$${l.price.toLocaleString()}` : 'Call'}</span>
                  {l.msrp != null && <span className="msrp">MSRP ${l.msrp.toLocaleString()}</span>}
                </div>

                {readCopy && (
                  <div className={`pread ${readCopy.tone}`}>
                    <span className="ic">!</span>
                    <span className="pt">{readCopy.html}</span>
                  </div>
                )}

                <div className="facts">
                  {l.daysOnMarket != null && (
                    <div className="fact"><div className="k">Days listed</div><div className="v">{l.daysOnMarket}</div></div>
                  )}
                  {bodyType && (
                    <div className="fact"><div className="k">Body</div><div className="v">{bodyType}</div></div>
                  )}
                  {drivetrain && (
                    <div className="fact"><div className="k">Drivetrain</div><div className="v">{drivetrain}</div></div>
                  )}
                  {transmission && (
                    <div className="fact"><div className="k">Transmission</div><div className="v">{transmission}</div></div>
                  )}
                  {l.mileage != null && (
                    <div className="fact"><div className="k">Mileage</div><div className="v">{l.mileage.toLocaleString()} mi</div></div>
                  )}
                  {fuelType && (
                    <div className="fact"><div className="k">Fuel</div><div className="v">{fuelType}</div></div>
                  )}
                </div>

                <div className="vinrow">
                  <span className="k">VIN</span>
                  <span className="v" style={{ fontFamily: 'ui-monospace, monospace' }}>{l.vin}</span>
                </div>

                <button type="button" className="btn btn-blue cta" onClick={() => setModalOpen(true)}>
                  Build my emails — $50 →
                </button>
                <p className="reassure">No account needed · emails send from your own inbox</p>
              </div>
            </div>
          </div>

          {/* "Your OutTheDoorDeals read" navy panel */}
          {l.priceReadTone && l.price != null && l.msrp != null && (
            <OtdReadPanel listing={l} />
          )}

          {/* Specifications */}
          <div className="specs">
            <h2>Specifications</h2>
            <p className="sub">Pulled from the dealer listing. Illustrative values shown where the feed is incomplete.</p>
            <div className="spec-grid">
              {transmission     && <div className="spec"><span className="k">Transmission</span><span className="v">{transmission}</span></div>}
              {drivetrain       && <div className="spec"><span className="k">Drivetrain</span><span className="v">{drivetrain}</span></div>}
              {bodyType         && <div className="spec"><span className="k">Body style</span><span className="v">{bodyType}</span></div>}
              {fuelType         && <div className="spec"><span className="k">Fuel type</span><span className="v">{fuelType}</span></div>}
              {engine           && <div className="spec"><span className="k">Engine</span><span className="v">{engine}</span></div>}
              {cylinders != null && <div className="spec"><span className="k">Cylinders</span><span className="v">{cylinders}</span></div>}
              {doors     != null && <div className="spec"><span className="k">Doors</span><span className="v">{doors}</span></div>}
              {seating   != null && <div className="spec"><span className="k">Seating</span><span className="v">{seating}</span></div>}
              {mpgCity   != null && <div className="spec"><span className="k">MPG city</span><span className="v">{mpgCity}</span></div>}
              {mpgHwy    != null && <div className="spec"><span className="k">MPG highway</span><span className="v">{mpgHwy}</span></div>}
              {l.exteriorColor   && <div className="spec"><span className="k">Exterior</span><span className="v">{l.exteriorColor}</span></div>}
              {intColor          && <div className="spec"><span className="k">Interior</span><span className="v">{intColor}</span></div>}
              {l.condition       && <div className="spec"><span className="k">Condition</span><span className="v">{l.condition}</span></div>}
              {stockNum          && <div className="spec"><span className="k">Stock #</span><span className="v">{stockNum}</span></div>}
            </div>
          </div>

          {/* Features */}
          {features.length > 0 && (
            <section className="detail-panel">
              <h2>Notable features</h2>
              <div className="feature-list">
                {features.map(f => <span key={f} className="feat">{f}</span>)}
              </div>
            </section>
          )}

          {/* Dealer */}
          {l.dealerName && (
            <section className="detail-panel">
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
                  {(() => {
                    // Prefer the deep VDP (the actual car page on the dealer's site);
                    // fall back to the dealer homepage when MarketCheck didn't ship one.
                    const href = externalUrl(l.listingUrl) ?? externalUrl(l.dealerWebsite)
                    return href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="dlink">
                        Visit dealer site ↗
                      </a>
                    ) : null
                  })()}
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

          <p className="foot-note">
            Listing data via {l.source ?? 'MarketCheck'}. OutTheDoorDeals is not affiliated with any dealership.
            Price read is an estimate based on listed price and MSRP.
          </p>
        </div>
      </main>
      <Footer />
      <PricingModal open={modalOpen} onClose={() => setModalOpen(false)} car={car} />
    </div>
  )
}

/**
 * Navy "Your OutTheDoorDeals read" panel — only renders when we have both
 * price and MSRP, so the meter math is meaningful. Mirrors the homepage
 * "The Math" section visually.
 */
function OtdReadPanel({ listing: l }: { listing: CarListing }) {
  const tone = l.priceReadTone!
  const price = l.price!
  const msrp  = l.msrp!
  const delta = l.priceReadDelta ?? (price - msrp)
  const fee   = 50

  // Bars are normalized to the largest of price/msrp so the chart stays inside the panel.
  const cap = Math.max(price, msrp, 1)
  const priceBar = Math.max(2, Math.round((price / cap) * 100))
  const msrpBar  = Math.max(2, Math.round((msrp  / cap) * 100))
  const feeBar   = Math.max(2, Math.round((fee   / cap) * 100))

  const headline = (() => {
    if (tone === 'over') {
      const days = l.daysOnMarket
      const sittingTail = days && days >= 21 ? `, and sitting ${days} days` : ''
      return <>Priced <span className="hl">{usd(Math.abs(delta))} above MSRP</span>{sittingTail}. That&apos;s leverage.</>
    }
    if (tone === 'under') {
      return <>Listed <span className="hl">{usd(Math.abs(delta))} below MSRP</span>. Good start — your emails close the rest.</>
    }
    return <>Priced <span className="hl">at sticker</span>. Most buyers stop here. You shouldn&apos;t.</>
  })()

  const paragraph = (() => {
    if (tone === 'over') {
      return `A car this far over sticker that hasn't moved in weeks is a dealer who's ready to deal. Your emails open with the out-the-door price, cite the MSRP, and let the other dealers in your results compete — so you're negotiating from the number that matters, not theirs.`
    }
    if (tone === 'under') {
      return `Already underpriced means the dealer expects you to close. We use that — your emails ask for OTD pricing in writing and force the add-ons into the open before you ever walk in.`
    }
    return `Sticker isn't the deal — out-the-door is. Your emails ask for the OTD breakdown from three dealers in your results and pit them against each other before anyone sets foot on a lot.`
  })()

  return (
    <div className="otd">
      <div className="otd-grid">
        <div>
          <span className="eye">Your OutTheDoorDeals read</span>
          <h2>{headline}</h2>
          <p>{paragraph}</p>
        </div>
        <div className="meter">
          <div className="row">
            <span className="lab">Listed price</span>
            <span className={`num${tone === 'over' ? ' over' : ''}`}>{usd(price)}</span>
          </div>
          <div className="bar"><span style={{ width: `${priceBar}%` }} /></div>
          <div className="row">
            <span className="lab">MSRP</span>
            <span className="num">{usd(msrp)}</span>
          </div>
          <div className="bar"><span style={{ width: `${msrpBar}%` }} /></div>
          <div className="row">
            <span className="lab">Your cost to start</span>
            <span className="num you">{usd(fee)}</span>
          </div>
          <div className="bar"><span style={{ width: `${feeBar}%` }} /></div>
        </div>
      </div>
    </div>
  )
}
