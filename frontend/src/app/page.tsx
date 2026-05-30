'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { trimStrings } from '@/lib/trim'
import { fetchMakes, fetchModels, fetchTrims, TaxonomyItem } from '@/lib/taxonomy'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

// ─── Hooks ────────────────────────────────────────────────────────────────────

function useInView<T extends Element>(threshold = 0.15) {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setInView(true); obs.disconnect() } },
      { threshold }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [threshold])
  return { ref, inView }
}

function useCountUp(target: number, duration = 1800, active = false) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!active) return
    let rafId: number
    let startTime: number | null = null
    const animate = (ts: number) => {
      if (!startTime) startTime = ts
      const progress = Math.min((ts - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setCount(Math.floor(eased * target))
      if (progress < 1) rafId = requestAnimationFrame(animate)
    }
    rafId = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(rafId)
  }, [target, duration, active])
  return count
}

// ─── Constants ────────────────────────────────────────────────────────────────

const DEALER_TACTICS = [
  {
    tactic: 'They anchor on monthly payment',
    counter:
      'Our scripts redirect every conversation back to the total out-the-door price — the only number that actually matters.',
  },
  {
    tactic: "They know you're emotionally attached",
    counter:
      'We arm you with market benchmarks and a walk-away price before you engage, so emotion never drives the deal.',
  },
  {
    tactic: 'They add fees and warranties at signing',
    counter:
      "We prep you with exact line-item callouts — you'll spot every markup before you put pen to paper.",
  },
]

// ─── Types ────────────────────────────────────────────────────────────────────

type PreviewResult = {
  dealerCount: number
  estimatedVehicleCount: number
  make: string
  model: string
  trim?: string | null
  year: string
  zipCode: string
}

type CarListing = {
  vin: string | null
  year: number
  make: string
  model: string
  trim: string | null
  condition: string
  price: number | null
  mileage: number | null
  dealerName: string | null
  imageUrl: string | null
  daysOnMarket: number | null
  source: string
}

// ─── Header ───────────────────────────────────────────────────────────────────

function Header() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 30)
    window.addEventListener('scroll', handler, { passive: true })
    return () => window.removeEventListener('scroll', handler)
  }, [])

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'bg-gray-950/95 backdrop-blur-md border-b border-white/5 shadow-xl shadow-black/20'
          : 'bg-transparent'
      }`}
    >
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center">

        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 bg-green-500 group-hover:bg-green-400 rounded-lg flex items-center justify-center transition-colors shrink-0">
            <span className="text-white font-black text-xs tracking-tight">OTD</span>
          </div>
          <span className="font-bold text-white text-base">
            OutTheDoor<span className="text-green-400">Deals</span>
          </span>
        </Link>

        {/* Desktop nav — ml-auto pushes to right edge */}
        <nav className="hidden md:flex items-center gap-1 ml-auto">
          {[
            { label: 'How it works', action: () => scrollTo('how-it-works') },
            { label: 'Pricing',      action: () => scrollTo('pricing') },
          ].map(({ label, action }) => (
            <button
              key={label}
              onClick={action}
              className="text-gray-400 hover:text-white text-sm px-3 py-2 rounded-lg hover:bg-white/5 transition-all"
            >
              {label}
            </button>
          ))}
          <Link
            href="/discover"
            className="text-gray-400 hover:text-white text-sm px-3 py-2 rounded-lg hover:bg-white/5 transition-all"
          >
            Discover Cars
          </Link>
          <a
            href="mailto:support@outthedoordeals.com"
            className="text-gray-400 hover:text-white text-sm px-3 py-2 rounded-lg hover:bg-white/5 transition-all"
          >
            Contact
          </a>
          <button
            onClick={() => scrollTo('get-started')}
            className="ml-3 bg-green-500 hover:bg-green-400 text-white font-bold text-sm py-2 px-5 rounded-lg transition-all hover:shadow-lg hover:shadow-green-500/20 active:scale-95"
          >
            Get Started →
          </button>
        </nav>

        {/* Mobile: logo + CTA only */}
        <button
          onClick={() => scrollTo('get-started')}
          className="md:hidden bg-green-500 hover:bg-green-400 text-white font-bold text-sm py-2 px-4 rounded-lg transition-colors"
        >
          Get Started
        </button>
      </div>
    </header>
  )
}

// ─── Pricing modal ────────────────────────────────────────────────────────────

function PricingModal({
  open,
  onClose,
  result,
}: {
  open: boolean
  onClose: () => void
  result: PreviewResult | null
}) {
  if (!open) return null

  const intakeUrl = result
    ? `/intake?make=${encodeURIComponent(result.make)}&model=${encodeURIComponent(result.model)}` +
      (result.trim ? `&trim=${encodeURIComponent(result.trim)}` : '') +
      `&year=${encodeURIComponent(result.year)}`
    : '/intake'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 relative anim-fade-up"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-5 text-gray-400 hover:text-gray-700 text-2xl font-light leading-none"
          aria-label="Close"
        >
          ×
        </button>

        <div className="text-center mb-6">
          <span className="inline-block bg-green-100 text-green-700 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide mb-4">
            One-time purchase
          </span>
          <div className="flex items-end justify-center gap-2 mb-1">
            <p className="text-5xl font-bold text-gray-900">$50</p>
            <p className="text-gray-400 mb-1.5 text-sm">per vehicle</p>
          </div>
          <p className="text-gray-500 text-sm">No subscription. No commission. No hidden fees.</p>
        </div>

        <ul className="space-y-3 mb-6">
          {[
            'Current incentives + regional market research for your area',
            'Personalized initial outreach email (ready to copy & send)',
            'Pushback, leverage, and closing email scripts',
            'Counteroffer email when dealers reply',
            'Nearby dealer list with contact info',
            'Valid for one vehicle until the deal is closed or you walk away',
          ].map(item => (
            <li key={item} className="flex items-start gap-3 text-sm text-gray-700">
              <span className="text-green-500 mt-0.5 shrink-0 font-bold">✓</span>
              {item}
            </li>
          ))}
        </ul>

        {result && (
          <p className="text-xs text-center text-gray-400 mb-4">
            For your {result.year} {result.make} {result.model} near {result.zipCode}
          </p>
        )}

        <Link
          href={intakeUrl}
          className="block w-full bg-green-500 hover:bg-green-400 text-white font-bold py-4 rounded-xl text-center text-lg transition-colors"
        >
          Get My Negotiation Package →
        </Link>

        <p className="text-xs text-center text-gray-400 mt-3">
          You&apos;ll fill in your full deal details on the next page.
        </p>
      </div>
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Home() {
  // Track toggle
  const [track, setTrack] = useState<'know' | 'find'>('know')

  // "I know what I want" state
  const [knowForm, setKnowForm] = useState({
    make: '', model: '', trim: '', year: new Date().getFullYear().toString(), zipCode: '',
  })

  // Taxonomy dropdown state (data fetched from /api/taxonomy/*, session-cached)
  const [makes,  setMakes]  = useState<TaxonomyItem[]>([])
  const [models, setModels] = useState<TaxonomyItem[]>([])
  const [trims,  setTrims]  = useState<TaxonomyItem[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [loadingTrims,  setLoadingTrims]  = useState(false)

  useEffect(() => { fetchMakes().then(setMakes) }, [])

  useEffect(() => {
    setModels([]); setTrims([])
    if (!knowForm.make) return
    setLoadingModels(true)
    fetchModels(knowForm.make).then(m => { setModels(m); setLoadingModels(false) })
  }, [knowForm.make])

  useEffect(() => {
    setTrims([])
    if (!knowForm.make || !knowForm.model) return
    setLoadingTrims(true)
    fetchTrims(knowForm.make, knowForm.model).then(t => { setTrims(t); setLoadingTrims(false) })
  }, [knowForm.make, knowForm.model])

  // Year dropdown options: current+1 down to current-25
  const yearOptions = Array.from({ length: 27 }, (_, i) => (new Date().getFullYear() + 1 - i).toString())
  const [previewResult, setPreviewResult]   = useState<PreviewResult | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError]     = useState('')
  const [showModal, setShowModal]           = useState(false)

  // "Help me find a car" state
  const [findMode, setFindMode]         = useState<'text' | 'filter'>('text')
  const [findQuery, setFindQuery]       = useState('')
  const [findFilters, setFindFilters]   = useState({
    make: '', condition: 'used', maxPrice: '', zipCode: '', radiusMiles: '50',
  })
  const [findResults, setFindResults]   = useState<CarListing[]>([])
  const [findCount, setFindCount]       = useState(0)
  const [findLoading, setFindLoading]   = useState(false)
  const [findError, setFindError]       = useState('')
  const [findSearched, setFindSearched] = useState(false)

  // Scroll-reveal refs
  const { ref: valueRef, inView: valueInView } = useInView<HTMLDivElement>()
  const { ref: howRef,   inView: howInView }   = useInView<HTMLDivElement>()
  const { ref: whyRef,   inView: whyInView }   = useInView<HTMLDivElement>()

  // Animated counter — starts once value section enters view
  const overpayCount = useCountUp(3934, 2000, valueInView)

  // Scroll to section handler
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // ── "I know what I want" handler ──

  const handlePreviewSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    setPreviewLoading(true)
    setPreviewError('')
    setPreviewResult(null)

    try {
      const trimmed = trimStrings(knowForm)
      const params = new URLSearchParams()
      params.set('make',    trimmed.make)
      params.set('model',   trimmed.model)
      params.set('year',    trimmed.year)
      params.set('zipCode', trimmed.zipCode)
      if (trimmed.trim) params.set('trim', trimmed.trim)
      const res = await fetch(`${API_URL}/api/search/preview?${params}`)
      if (!res.ok) throw new Error('Search failed')
      const data: PreviewResult = await res.json()
      if (data.dealerCount === 0) {
        setPreviewError('No dealerships found near that zip code. Try a nearby zip or check the make spelling.')
        return
      }
      setPreviewResult(data)
    } catch {
      setPreviewError('Search unavailable right now. You can still proceed directly to the deal form.')
    } finally {
      setPreviewLoading(false)
    }
  }

  // ── "Help me find a car" handler ──

  const handleFindSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    setFindLoading(true)
    setFindError('')
    setFindResults([])
    setFindSearched(false)

    try {
      const body =
        findMode === 'text'
          ? { query: findQuery.trim() }
          : {
              filters: {
                make:        findFilters.make.trim()    || null,
                condition:   findFilters.condition      || null,
                maxPrice:    findFilters.maxPrice       ? parseFloat(findFilters.maxPrice) : null,
                zipCode:     findFilters.zipCode.trim(),
                radiusMiles: parseInt(findFilters.radiusMiles),
              },
            }

      const res = await fetch(`${API_URL}/api/discovery/search`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(body),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error((err as { error?: string }).error || 'Search failed')
      }

      const data = await res.json()
      setFindResults((data.listings ?? []).slice(0, 4))
      setFindCount(data.count ?? 0)
      setFindSearched(true)
    } catch (err: unknown) {
      setFindError(err instanceof Error ? err.message : 'Search failed. Please try again.')
    } finally {
      setFindLoading(false)
    }
  }

  const viewAllUrl = () =>
    findMode === 'text' ? `/discover?q=${encodeURIComponent(findQuery)}` : `/discover`

  const intakeFromListing = (l: CarListing) => {
    const p = new URLSearchParams({
      make: l.make ?? '', model: l.model ?? '',
      year: l.year?.toString() ?? '', condition: l.condition ?? 'used',
      listingSource: 'marketcheck',
    })
    if (l.vin) p.set('vin', l.vin)
    return `/intake?${p}`
  }

  // ── Shared input styles ──

  const inputClass =
    'w-full border border-gray-200 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-green-500 text-gray-800 text-sm bg-white'
  const labelClass =
    'block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wide'

  return (
    <main className="min-h-screen bg-white">
      <Header />
      <PricingModal open={showModal} onClose={() => setShowModal(false)} result={previewResult} />

      {/* ── Hero ── */}
      <section className="hero-bg text-white relative overflow-hidden min-h-[600px]">

        {/* Right-bleed image — sits behind content, bleeds to viewport edge */}
        <div className="absolute inset-y-0 right-0 w-[48%] hidden md:block pointer-events-none">
          <img
            src="https://images.unsplash.com/photo-1767907571229-01cf4ba03590?ixlib=rb-4.0.0&w=1400&q=80"
            alt="Luxury cars in showroom"
            className="w-full h-full object-cover object-center"
            loading="eager"
          />
          {/* Blend gradient: dark on left → transparent on right */}
          <div className="absolute inset-0 bg-gradient-to-r from-gray-900 via-gray-900/70 to-transparent" />
          {/* Bottom fade for content continuity */}
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-gray-900/60 to-transparent" />
        </div>

        {/* Content — constrained, sits above image layer */}
        <div className="max-w-6xl mx-auto px-6 pt-36 pb-28 relative z-10 anim-fade-in">
          <div className="max-w-xl">

            <h1 className="text-6xl font-bold leading-[1.08] mb-7">
              Their Game.<br />
              Your Rules.<br />
              <span className="relative inline-block">
                <span className="text-shimmer">Drive Out Ahead.</span>
                <span className="absolute -bottom-1 left-0 w-full h-0.5 bg-green-400/60 rounded-full origin-left anim-draw-underline" />
              </span>
            </h1>

            <p className="text-gray-300 text-xl mb-10 leading-relaxed">
              Car buying shouldn&apos;t require months of research or hours at a dealership.
              We find the best options near you, surface smarter alternatives you might be
              missing, and write your negotiation scripts — ready to send from your own inbox.
            </p>

            {/* 3-part value grid */}
            <div className="grid grid-cols-3 gap-4 mb-10">
              {[
                {
                  icon: '🔍',
                  title: 'Find the right car',
                  desc: 'Browse live inventory with AI alternative suggestions',
                },
                {
                  icon: '📊',
                  title: 'Know what to pay',
                  desc: 'Regional benchmarks, incentives & market research',
                },
                {
                  icon: '✉️',
                  title: 'Scripts that close',
                  desc: '5+ ready-to-send emails for every stage of the deal',
                },
              ].map(({ icon, title, desc }) => (
                <div key={title} className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <div className="text-2xl mb-2">{icon}</div>
                  <div className="text-xs font-bold text-white leading-snug mb-1">{title}</div>
                  <div className="text-xs text-gray-400 leading-snug">{desc}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 mb-6">
              <button
                onClick={() => scrollTo('get-started')}
                className="bg-green-500 hover:bg-green-400 text-white font-bold py-4 px-9 rounded-xl text-base transition-all hover:shadow-lg hover:shadow-green-500/25 active:scale-95"
              >
                Get Started →
              </button>
              <button
                onClick={() => scrollTo('how-it-works')}
                className="text-gray-300 hover:text-white font-medium py-4 px-7 rounded-xl border border-gray-700 hover:border-gray-500 text-base transition-colors"
              >
                How it works
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {['No signup required', '$50 flat fee', '84k+ dealer network'].map(badge => (
                <span
                  key={badge}
                  className="text-xs text-gray-500 border border-gray-700 rounded-full px-3 py-1.5"
                >
                  {badge}
                </span>
              ))}
            </div>

          </div>
        </div>
      </section>

      {/* ── Stats strip ── */}
      <section className="bg-green-500 text-white py-5">
        <div className="max-w-4xl mx-auto px-6 flex flex-wrap justify-center gap-8 text-center">
          {[
            { stat: '$50',    label: 'flat fee per vehicle' },
            { stat: '5+',     label: 'ready-to-send email scripts' },
            { stat: '84k+',   label: 'dealers in our network' },
            { stat: '$0',     label: 'commissions or hidden fees' },
          ].map(({ stat, label }) => (
            <div key={label}>
              <p className="text-2xl font-bold">{stat}</p>
              <p className="text-green-100 text-sm">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Consumer value: The Dealer's Playbook ── */}
      <section className="py-24 px-6 bg-gray-950 text-white overflow-hidden">
        <div ref={valueRef} className="max-w-5xl mx-auto">

          <div className={valueInView ? 'anim-fade-up' : 'opacity-0'} style={{ animationDelay: '0s' }}>
            <p className="text-green-400 text-xs font-bold uppercase tracking-[0.2em] mb-4 text-center">
              Level the playing field
            </p>
            <h2 className="text-4xl md:text-5xl font-bold mb-5 leading-tight text-center">
              The Dealer Has a Playbook.<br />Now You Do Too.
            </h2>
            <p className="text-gray-400 text-lg max-w-xl mx-auto text-center mb-16">
              Salespeople spend months learning negotiation tactics. Most buyers walk in
              once and wing it. We close that gap.
            </p>
          </div>

          {/* Tactic ↔ counter cards */}
          <div className="grid md:grid-cols-3 gap-5 mb-20">
            {DEALER_TACTICS.map(({ tactic, counter }, i) => (
              <div
                key={tactic}
                className={`rounded-2xl overflow-hidden transition-transform hover:-translate-y-1 hover:shadow-xl hover:shadow-black/40 ${
                  valueInView ? 'anim-fade-up' : 'opacity-0'
                }`}
                style={{ animationDelay: `${i * 0.15 + 0.2}s` }}
              >
                <div className="bg-gray-800 border-l-4 border-red-500/70 p-5">
                  <p className="text-red-400 text-[10px] font-bold uppercase tracking-widest mb-2 flex items-center gap-1.5">
                    <span>⚠</span> Dealer tactic
                  </p>
                  <p className="text-gray-100 font-semibold text-sm leading-snug">{tactic}</p>
                </div>
                <div className="bg-[#0a1f11] border-l-4 border-green-500/70 p-5">
                  <p className="text-green-400 text-[10px] font-bold uppercase tracking-widest mb-2 flex items-center gap-1.5">
                    <span>✓</span> Our counter
                  </p>
                  <p className="text-gray-300 text-sm leading-relaxed">{counter}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Savings counter */}
          <div
            className={`border-t border-gray-800 pt-16 text-center ${
              valueInView ? 'anim-fade-up' : 'opacity-0'
            }`}
            style={{ animationDelay: '0.65s' }}
          >
            <p className="text-gray-500 text-sm uppercase tracking-widest mb-4">
              Average added to new car prices by the franchised dealer model
            </p>
            <div className="flex items-end justify-center gap-1 mb-2">
              <span className="text-4xl font-light text-gray-500 mb-2">$</span>
              <span className="text-8xl font-bold text-white leading-none tabular-nums">
                {overpayCount.toLocaleString()}
              </span>
            </div>
            <p className="text-gray-500 text-xs mb-1">
              $3,934–$4,992 added by overhead, lot inventory, and franchise laws — before add-ons or financing markups
            </p>
            <p className="text-gray-600 text-xs mb-10">
              Source: International Center for Law & Economics (ICLE), 2024
            </p>
            <div className="inline-flex flex-wrap items-center justify-center gap-4 bg-white/5 border border-white/10 rounded-2xl px-8 py-5">
              <div className="text-center">
                <p className="text-gray-500 text-xs uppercase tracking-wide mb-1">Your investment</p>
                <p className="text-white font-bold text-2xl">$50</p>
              </div>
              <span className="text-gray-700 text-2xl hidden sm:block">→</span>
              <div className="text-center">
                <p className="text-gray-500 text-xs uppercase tracking-wide mb-1">Potential savings</p>
                <p className="text-green-400 font-bold text-2xl">$3,900+</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Two-track search ── */}
      <section id="get-started" className="py-20 px-6 bg-gray-50 scroll-mt-16">
        <div className="max-w-3xl mx-auto">

          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold mb-3">Where Do You Want to Start?</h2>
            <p className="text-gray-500 max-w-lg mx-auto">
              Already have a car in mind, or still figuring it out? Pick your path below.
            </p>
          </div>

          {/* Track selector */}
          <div className="grid grid-cols-2 gap-4 mb-8">
            <button
              onClick={() => { setTrack('know'); setFindSearched(false); setFindResults([]) }}
              className={`rounded-2xl border-2 p-6 text-left transition-all ${
                track === 'know'
                  ? 'border-green-500 bg-white shadow-md shadow-green-100'
                  : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm'
              }`}
            >
              <div className="text-2xl mb-2">🎯</div>
              <h3 className={`font-bold text-base mb-1 ${track === 'know' ? 'text-green-700' : 'text-gray-800'}`}>
                I know what I want
              </h3>
              <p className="text-gray-500 text-sm leading-snug">
                I have a specific make, model, and year in mind. Get me negotiation scripts.
              </p>
            </button>

            <button
              onClick={() => { setTrack('find'); setPreviewResult(null); setPreviewError('') }}
              className={`rounded-2xl border-2 p-6 text-left transition-all ${
                track === 'find'
                  ? 'border-green-500 bg-white shadow-md shadow-green-100'
                  : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm'
              }`}
            >
              <div className="text-2xl mb-2">🔍</div>
              <h3 className={`font-bold text-base mb-1 ${track === 'find' ? 'text-green-700' : 'text-gray-800'}`}>
                Help me find a car
              </h3>
              <p className="text-gray-500 text-sm leading-snug">
                I have a budget and rough idea. Show me what&apos;s available near me.
              </p>
            </button>
          </div>

          {/* ── Track: I know what I want ── */}
          {track === 'know' && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 anim-fade-up">
              <form onSubmit={handlePreviewSearch}>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div>
                    <label className={labelClass}>Make</label>
                    <select className={inputClass}
                      value={knowForm.make}
                      onChange={e => setKnowForm(f => ({ ...f, make: e.target.value, model: '', trim: '' }))}
                      required
                      disabled={makes.length === 0}
                    >
                      <option value="">{makes.length === 0 ? 'Loading…' : 'Select a make'}</option>
                      {[...makes].sort((a, b) => a.name.localeCompare(b.name)).map(m =>
                        <option key={m.name} value={m.name}>{m.name}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Model</label>
                    <select className={inputClass}
                      value={knowForm.model}
                      onChange={e => setKnowForm(f => ({ ...f, model: e.target.value, trim: '' }))}
                      required
                      disabled={!knowForm.make || loadingModels}
                    >
                      <option value="">
                        {!knowForm.make ? 'Pick a make first'
                          : loadingModels ? 'Loading…'
                          : models.length === 0 ? 'No models found'
                          : 'Select a model'}
                      </option>
                      {[...models].sort((a, b) => a.name.localeCompare(b.name)).map(m =>
                        <option key={m.name} value={m.name}>{m.name}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Trim <span className="text-gray-400 normal-case tracking-normal">(optional)</span></label>
                    <select className={inputClass}
                      value={knowForm.trim}
                      onChange={e => setKnowForm(f => ({ ...f, trim: e.target.value }))}
                      disabled={!knowForm.model || loadingTrims}
                    >
                      <option value="">
                        {!knowForm.model ? 'Pick a model first'
                          : loadingTrims ? 'Loading…'
                          : trims.length === 0 ? 'Any trim'
                          : 'Any trim'}
                      </option>
                      {[...trims].sort((a, b) => a.name.localeCompare(b.name)).map(t =>
                        <option key={t.name} value={t.name}>{t.name}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Year</label>
                    <select className={inputClass}
                      value={knowForm.year}
                      onChange={e => setKnowForm(f => ({ ...f, year: e.target.value }))}
                      required
                    >
                      {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className={labelClass}>Zip Code</label>
                    <input className={inputClass} placeholder="75034" inputMode="numeric"
                      value={knowForm.zipCode}
                      onChange={e => setKnowForm(f => ({ ...f, zipCode: e.target.value }))} required />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={previewLoading}
                  className="w-full bg-gray-900 hover:bg-gray-800 disabled:bg-gray-400 text-white font-bold py-3.5 rounded-xl transition-all hover:shadow-lg active:scale-[0.98]"
                >
                  {previewLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Checking availability…
                    </span>
                  ) : (
                    'Check Availability →'
                  )}
                </button>
              </form>

              {previewResult && (
                <div className="mt-6 p-5 bg-green-50 border border-green-200 rounded-xl text-center anim-fade-up">
                  <p className="text-green-800 text-base font-bold mb-1">
                    We found at least {previewResult.estimatedVehicleCount} {previewResult.make}{' '}
                    {previewResult.model}{previewResult.trim ? ` ${previewResult.trim}` : ''}s across{' '}
                    {previewResult.dealerCount} dealership{previewResult.dealerCount !== 1 ? 's' : ''} near{' '}
                    {previewResult.zipCode}.
                  </p>
                  <p className="text-green-700 text-sm mb-5">
                    Ready to get your personalized negotiation emails for $50?
                  </p>
                  <button
                    onClick={() => setShowModal(true)}
                    className="bg-green-500 hover:bg-green-400 text-white font-bold py-3 px-8 rounded-xl transition-all hover:shadow-lg hover:shadow-green-500/25 active:scale-95"
                  >
                    Get Started — $50 →
                  </button>
                </div>
              )}

              {previewError && (
                <div className="mt-5 text-sm text-center space-y-2">
                  <p className="text-red-600">{previewError}</p>
                  <Link href="/intake" className="text-green-600 underline text-xs">
                    Skip ahead to the deal form →
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* ── Track: Help me find a car ── */}
          {track === 'find' && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 anim-fade-up">

              {/* Sub-mode toggle */}
              <div className="flex gap-2 mb-5">
                <button
                  onClick={() => setFindMode('text')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    findMode === 'text' ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  Describe it
                </button>
                <button
                  onClick={() => setFindMode('filter')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    findMode === 'filter' ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  Use filters
                </button>
              </div>

              <form onSubmit={handleFindSearch}>
                {findMode === 'text' ? (
                  <div className="mb-4">
                    <label className={labelClass}>Describe what you&apos;re looking for</label>
                    <input
                      className={inputClass}
                      placeholder="e.g. used SUV under $25k, under 80k miles, near 75034"
                      value={findQuery}
                      onChange={e => setFindQuery(e.target.value)}
                      required
                    />
                    <p className="text-xs text-gray-400 mt-1.5">Include your zip code for local results.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div>
                      <label className={labelClass}>Make</label>
                      <input className={inputClass} placeholder="Any"
                        value={findFilters.make}
                        onChange={e => setFindFilters(f => ({ ...f, make: e.target.value }))} />
                    </div>
                    <div>
                      <label className={labelClass}>Condition</label>
                      <select className={inputClass} value={findFilters.condition}
                        onChange={e => setFindFilters(f => ({ ...f, condition: e.target.value }))}>
                        <option value="">Any</option>
                        <option value="new">New</option>
                        <option value="used">Used</option>
                        <option value="cpo">CPO</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Max Price ($)</label>
                      <input className={inputClass} type="number" placeholder="30000"
                        value={findFilters.maxPrice}
                        onChange={e => setFindFilters(f => ({ ...f, maxPrice: e.target.value }))} />
                    </div>
                    <div>
                      <label className={labelClass}>Zip Code *</label>
                      <input className={inputClass} placeholder="75034"
                        value={findFilters.zipCode}
                        onChange={e => setFindFilters(f => ({ ...f, zipCode: e.target.value }))} required />
                    </div>
                    <div className="col-span-2">
                      <label className={labelClass}>Search Radius</label>
                      <select className={inputClass} value={findFilters.radiusMiles}
                        onChange={e => setFindFilters(f => ({ ...f, radiusMiles: e.target.value }))}>
                        <option value="25">25 miles</option>
                        <option value="50">50 miles</option>
                        <option value="100">100 miles</option>
                      </select>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={findLoading}
                  className="w-full bg-gray-900 hover:bg-gray-800 disabled:bg-gray-400 text-white font-bold py-3.5 rounded-xl transition-all hover:shadow-lg active:scale-[0.98]"
                >
                  {findLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Searching inventory…
                    </span>
                  ) : (
                    'Search Cars →'
                  )}
                </button>
              </form>

              {findError && (
                <p className="mt-4 text-sm text-red-600 text-center">{findError}</p>
              )}

              {findSearched && findResults.length === 0 && !findError && (
                <p className="mt-6 text-center text-gray-500 text-sm">
                  No listings found. Try widening your search or adjusting filters.
                </p>
              )}

              {findResults.length > 0 && (
                <div className="mt-6 anim-fade-up">
                  <p className="text-xs text-gray-500 mb-3">
                    Showing {findResults.length} of {findCount.toLocaleString()} results
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {findResults.map((l, i) => (
                      <div
                        key={l.vin ?? i}
                        className="border border-gray-100 rounded-xl overflow-hidden bg-gray-50 hover:shadow-md hover:-translate-y-0.5 transition-all"
                      >
                        {l.imageUrl && (
                          <img
                            src={l.imageUrl}
                            alt={`${l.year} ${l.make} ${l.model}`}
                            className="w-full h-28 object-cover"
                            onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                          />
                        )}
                        <div className="p-3">
                          <p className="font-bold text-gray-900 text-xs leading-tight">
                            {l.year} {l.make} {l.model}
                          </p>
                          <p className="text-green-700 font-bold text-sm mt-0.5">
                            {l.price
                              ? new Intl.NumberFormat('en-US', {
                                  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
                                }).format(l.price)
                              : 'N/A'}
                          </p>
                          <Link
                            href={intakeFromListing(l)}
                            className="mt-2 block text-center text-xs bg-green-500 hover:bg-green-400 text-white font-bold py-1.5 rounded-lg transition-colors"
                          >
                            Negotiate →
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                  {findCount > 4 && (
                    <Link
                      href={viewAllUrl()}
                      className="mt-4 block text-center text-sm text-green-600 hover:underline font-medium"
                    >
                      See all {findCount.toLocaleString()} results in the full inventory browser →
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ── How it works ── */}
      <section id="how-it-works" className="py-20 px-6 bg-gray-900 scroll-mt-16">
        <div ref={howRef} className="max-w-5xl mx-auto">

          <div className={`text-center mb-16 ${howInView ? 'anim-fade-up' : 'opacity-0'}`}>
            <h2 className="text-3xl font-bold mb-3 text-white">How It Works</h2>
            <p className="text-gray-400 max-w-lg mx-auto">
              Three steps between you and a better deal.
            </p>
          </div>

          <div className="relative">
            {/* Timeline connector — desktop only */}
            <div
              className={`hidden md:block absolute top-[26px] left-[calc(16.67%+24px)] right-[calc(16.67%+24px)] h-px origin-left ${
                howInView ? 'anim-draw-line' : 'scale-x-0'
              }`}
              style={{
                background: 'linear-gradient(to right, #3b82f6, #22c55e, #a855f7)',
                animationDelay: '0.3s',
              }}
            />

            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  step: '1',
                  title: 'Tell Us About Your Deal',
                  desc: 'Fill out a quick form — car, purchase type, budget, zip. Takes about 2 minutes.',
                  circle: 'bg-blue-600 text-white',
                  accent: 'group-hover:border-blue-500/40',
                },
                {
                  step: '2',
                  title: 'We Research & Write Your Scripts',
                  desc: 'We pull current manufacturer incentives and regional benchmarks, then generate negotiation scripts tailored to your exact situation.',
                  circle: 'bg-green-600 text-white',
                  accent: 'group-hover:border-green-500/40',
                },
                {
                  step: '3',
                  title: 'You Send. You Save.',
                  desc: 'Copy the scripts, send them to nearby dealers from your own inbox, and follow the playbook as they respond.',
                  circle: 'bg-purple-600 text-white',
                  accent: 'group-hover:border-purple-500/40',
                },
              ].map((item, i) => (
                <div
                  key={item.step}
                  className={`group bg-gray-800 rounded-2xl p-8 border border-gray-700/50 text-center transition-all hover:shadow-xl hover:shadow-black/30 hover:-translate-y-1 ${item.accent} ${
                    howInView ? 'anim-fade-up' : 'opacity-0'
                  }`}
                  style={{ animationDelay: `${i * 0.15 + 0.3}s` }}
                >
                  <div className={`w-12 h-12 ${item.circle} rounded-full flex items-center justify-center font-bold text-xl mx-auto mb-5 relative z-10 shadow-lg`}>
                    {item.step}
                  </div>
                  <h3 className="text-lg font-bold mb-3 text-white">{item.title}</h3>
                  <p className="text-gray-400 text-sm leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div
            className={`mt-14 rounded-2xl overflow-hidden shadow-2xl shadow-black/40 ${howInView ? 'anim-fade-up' : 'opacity-0'}`}
            style={{ animationDelay: '0.7s' }}
          >
            <img
              src="https://images.pexels.com/photos/29566906/pexels-photo-29566906.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=1"
              alt="Rows of new cars at a dealership lot"
              className="w-full h-52 object-cover"
            />
          </div>
        </div>
      </section>

      {/* ── Why it works + Pricing ── */}
      <section id="pricing" className="py-24 px-6 bg-slate-50 scroll-mt-16">
        <div ref={whyRef} className="max-w-6xl mx-auto grid md:grid-cols-2 gap-12 items-start">

          {/* Left: Why sending yourself wins */}
          <div className={whyInView ? 'anim-slide-left' : 'opacity-0'}>
            <p className="text-green-600 text-xs font-bold uppercase tracking-[0.2em] mb-3">
              The OTTD approach
            </p>
            <h2 className="text-3xl font-bold mb-2 text-gray-900">Why Sending It Yourself Wins</h2>
            <p className="text-gray-500 text-sm mb-8 leading-relaxed">
              Most services act as a middleman between you and the dealer. We hand you the
              intel and the words — you stay in the driver&apos;s seat.
            </p>
            <div className="space-y-3">
              {[
                {
                  title: 'Dealers see a real buyer',
                  desc: "When the email comes from your inbox, it's a live lead. Dealers respond to that in a way they don't with third-party services.",
                },
                {
                  title: 'You control the timeline',
                  desc: 'You decide when to follow up, when to push, and when to walk. Our scripts give you the exact words for every moment.',
                },
                {
                  title: 'No middleman markup',
                  desc: 'Every dollar saved goes directly to you. We charge $50 flat — not a cut of your savings.',
                },
                {
                  title: 'AI alternatives, not just what you searched for',
                  desc: "We surface smarter picks you might have missed — same budget, better value. You choose what to negotiate.",
                },
              ].map(({ title, desc }) => (
                <div
                  key={title}
                  className="flex items-start gap-4 group p-4 rounded-xl hover:bg-white hover:shadow-sm transition-all cursor-default border border-transparent hover:border-gray-100"
                >
                  <div className="w-8 h-8 bg-green-100 group-hover:bg-green-500 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                    <span className="text-green-600 group-hover:text-white text-sm font-bold transition-colors">✓</span>
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 mb-0.5">{title}</h3>
                    <p className="text-gray-500 text-sm leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Pricing */}
          <div
            className={whyInView ? 'anim-slide-right' : 'opacity-0'}
            style={{ animationDelay: '0.1s' }}
          >
            <div className="bg-gray-900 text-white rounded-2xl p-8 sticky top-8">
              <p className="text-green-400 text-xs font-bold uppercase tracking-[0.2em] mb-5">
                Simple, honest pricing
              </p>
              <div className="flex items-end gap-2 mb-1">
                <p className="text-6xl font-bold">$50</p>
                <p className="text-gray-400 mb-2">per vehicle</p>
              </div>
              <p className="text-gray-500 text-sm mb-8">One-time. No subscription. No commission on savings.</p>

              <ul className="space-y-3 mb-8">
                {[
                  'Live inventory search across 84k+ dealers',
                  'AI alternative suggestions for your budget',
                  'Current incentives, regional benchmarks & market research',
                  'Personalized initial outreach email',
                  'Pushback, leverage, and closing email scripts',
                  'Counteroffer email when dealers reply',
                  'Nearby dealer list with contact info',
                ].map(item => (
                  <li key={item} className="flex items-start gap-3 text-sm text-gray-300">
                    <span className="text-green-400 mt-0.5 shrink-0">✓</span>
                    {item}
                  </li>
                ))}
              </ul>

              <button
                onClick={() => setShowModal(true)}
                className="w-full bg-green-500 hover:bg-green-400 text-white font-bold py-4 rounded-xl text-lg transition-all hover:shadow-lg hover:shadow-green-500/25 active:scale-[0.98]"
              >
                Get Started — $50 →
              </button>
              <p className="text-center text-gray-600 text-xs mt-3">
                No signup required. Fill in deal details on the next page.
              </p>
            </div>
          </div>

        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="bg-gray-950 text-center py-12 px-6">
        <p className="text-gray-500 text-sm">
          © {new Date().getFullYear()} OutTheDoorDeals. Not affiliated with any dealership.
        </p>
        <p className="mt-1 text-gray-600 text-sm">
          Questions?{' '}
          <a href="mailto:support@outthedoordeals.com" className="text-green-500 hover:text-green-400 transition-colors">
            support@outthedoordeals.com
          </a>
        </p>
      </footer>
    </main>
  )
}
