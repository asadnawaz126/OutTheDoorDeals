'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { trimStrings } from '@/lib/trim'
import { fetchMakes, fetchModels, fetchTrims, TaxonomyItem } from '@/lib/taxonomy'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

/* ─── Hooks ─────────────────────────────────────────────────────────────────── */

function useInView<T extends Element>(threshold = 0.4) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || inView) return
    const io = new IntersectionObserver(
      entries => entries.forEach(e => { if (e.isIntersecting) { setInView(true); io.disconnect() } }),
      { threshold },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [inView, threshold])
  return { ref, inView }
}

/** Ease-out-cubic count-up matching the showroom spec (1500ms, toLocaleString output). */
function useCountUp(target: number, active: boolean, duration = 1500) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!active) return
    let raf = 0
    const start = performance.now()
    const step = (now: number) => {
      const p = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - p, 3)
      setValue(Math.round(target * eased))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, active, duration])
  return value
}

/* ─── Types ─────────────────────────────────────────────────────────────────── */

type PreviewResult = {
  dealerCount: number
  estimatedVehicleCount: number
  make: string
  model: string
  trim?: string | null
  year: string
  zipCode: string
}

/* ─── Header ────────────────────────────────────────────────────────────────── */

function Header() {
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  return (
    <header className="nav">
      <div className="wrap nav-in">
        <a className="brand" href="#"><span className="mark" /> OutTheDoorDeals</a>
        <nav className="nav-links">
          <a href="#how" onClick={e => { e.preventDefault(); scrollTo('how') }}>How it works</a>
          <a href="#playbook" onClick={e => { e.preventDefault(); scrollTo('playbook') }}>The playbook</a>
          <a href="#cost" onClick={e => { e.preventDefault(); scrollTo('cost') }}>The math</a>
          <a href="#price" onClick={e => { e.preventDefault(); scrollTo('price') }}>Pricing</a>
        </nav>
        <button className="btn btn-cyan" onClick={() => scrollTo('start')}>Get started</button>
      </div>
    </header>
  )
}

/* ─── Hero (with Deal Card) ─────────────────────────────────────────────────── */

const DEAL_MATCHES = [
  { id: 'rav4-xle',   name: '2025 RAV4 XLE',      dealer: 'Riverside Toyota',     dist: '14 mi', price: '$33,480' },
  { id: 'rav4-le',    name: '2025 RAV4 LE',       dealer: 'Anaheim Toyota',       dist: '22 mi', price: '$31,420' },
  { id: 'rav4-xse',   name: '2025 RAV4 Hybrid XSE', dealer: 'Long Beach Toyota',  dist: '28 mi', price: '$36,210' },
]

// Sample sequence shown in the hero demo card — mirrors the real script stages
// (initial → pushback → leverage → close → F&I) the app generates.
type EmailPart = string | { hl: string }
type SampleEmail = { stage: string; parts: EmailPart[] }
const SAMPLE_EMAILS: SampleEmail[] = [
  {
    stage: 'Initial outreach',
    parts: [
      "Hi — I'm ready to buy a ", { hl: '2025 RAV4 XLE' },
      " this week and I'm comparing a few dealers nearby. Could you send your best ",
      { hl: 'out-the-door price' }, ', all fees included?',
    ],
  },
  {
    stage: 'Pushback',
    parts: [
      'Thanks for the quote. Can you break that down by ',
      { hl: 'MSRP, discount, and fees' },
      ' — and confirm the ', { hl: 'final out-the-door number' },
      '? I want apples to apples between dealers.',
    ],
  },
  {
    stage: 'Leverage',
    parts: [
      'I have a written ', { hl: '$32,900 out-the-door' },
      " quote from a nearby dealer. If you can beat that by Thursday, I'll come in and sign the same day.",
    ],
  },
  {
    stage: 'Final close',
    parts: [
      'Locking it in today. If you can hold ', { hl: '$32,500 out-the-door' },
      " in writing and have the car ready, I'll be in by 6pm with a ",
      { hl: "cashier's check" }, '.',
    ],
  },
  {
    stage: 'Finance office',
    parts: [
      "One more thing before we sign — I'll be ",
      { hl: 'declining all add-ons' },
      ' (extended warranty, paint protection, gap). Please make sure paperwork reflects only the ',
      { hl: 'agreed OTD price' }, '.',
    ],
  },
]

function emailToPlainText(parts: EmailPart[]): string {
  return parts.map(p => typeof p === 'string' ? p : p.hl).join('')
}

function DealCard() {
  const [selected, setSelected] = useState(DEAL_MATCHES[0].id)
  const [emailIdx, setEmailIdx] = useState(0)
  const [copied, setCopied] = useState(false)
  const email = SAMPLE_EMAILS[emailIdx]

  const handleCopy = async () => {
    try { await navigator.clipboard.writeText(emailToPlainText(email.parts)) } catch { /* ignore */ }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }
  const handleNext = () => {
    setEmailIdx(i => (i + 1) % SAMPLE_EMAILS.length)
    setCopied(false)
  }

  return (
    <div className="deal">
      <div className="deal-top">
        <span className="ic">RV</span>
        <span className="ti">Your deal<small>2025 Toyota RAV4 · near 90210</small></span>
        <span className="status"><span className="d" /> Ready</span>
      </div>
      <div className="deal-body">
        <div className="row-h"><span>Best matches near you</span><span>12 found</span></div>
        {DEAL_MATCHES.slice(0, 1).map(m => (
          <button
            key={m.id}
            type="button"
            className={`car ${selected === m.id ? 'sel' : ''}`}
            onClick={() => setSelected(m.id)}
          >
            <span className="ph" />
            <span>
              <span className="nm">{m.name}</span>
              <span className="meta">{m.dealer} · {m.dist}</span>
            </span>
            <span className="pr"><b>{m.price}</b><small>out-the-door</small></span>
          </button>
        ))}
        <div className="alt">✨ Smart alternative · Honda CR-V EX — same budget, more cargo room</div>
        <div className="draft">
          <div className="dh">
            {email.stage} email <span className="tag">Email {emailIdx + 1} of {SAMPLE_EMAILS.length}</span>
          </div>
          <div className="dt" key={emailIdx} style={{ animation: 'pbin .28s ease' }}>
            {email.parts.map((p, i) =>
              typeof p === 'string'
                ? <span key={i}>{p}</span>
                : <span key={i} className="hl">{p.hl}</span>
            )}
          </div>
          <div className="send">
            <button type="button" className="btn btn-blue" onClick={handleCopy}>
              {copied ? '✓ Copied' : 'Copy & send'}
            </button>
            <button type="button" className="btn btn-line" onClick={handleNext}>Next email</button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Hero() {
  const scrollToStart = () => document.getElementById('start')?.scrollIntoView({ behavior: 'smooth' })
  const scrollToHow   = () => document.getElementById('how')  ?.scrollIntoView({ behavior: 'smooth' })
  return (
    <section className="hero">
      <Header />
      <div className="wrap hero-grid">
        <div>
          <span className="pill"><span className="live" /> Live prices from 84,000+ dealers</span>
          <h1>The dealership&apos;s edge,<br /><span className="u">handed to you.</span></h1>
          <p className="lead">
            We find the right car near you, spot smarter alternatives, and write the exact emails to
            send — ready to go from your own inbox. You stay in control the whole way.
          </p>
          <div className="hero-cta">
            <button className="btn btn-cyan" onClick={scrollToStart}>Start my deal — $50</button>
            <button className="btn btn-ghost" onClick={scrollToHow}>See how it works</button>
          </div>
          <div className="trust">
            <span className="t"><b>$50</b> flat fee</span>
            <span className="t"><b>5+</b> ready-to-send emails</span>
            <span className="t"><b>No</b> account needed</span>
          </div>
        </div>
        <DealCard />
      </div>
    </section>
  )
}

/* ─── How it works ──────────────────────────────────────────────────────────── */

function HowItWorks() {
  return (
    <section id="how">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">How it works</span>
          <h2>Three steps between you and a better price.</h2>
          <p>No spreadsheets, no Saturdays lost at the dealership. About two minutes to start.</p>
        </div>
        <div className="steps">
          <div className="stp">
            <div className="n">1</div>
            <h3>Tell us about your deal</h3>
            <p>The car you want, your budget, and your zip. No account, no commitment.</p>
          </div>
          <div className="stp">
            <div className="n">2</div>
            <h3>We do the homework</h3>
            <p>We pull current pricing and incentives near you, then write emails tailored to your exact situation.</p>
          </div>
          <div className="stp">
            <div className="n">3</div>
            <h3>You send. You save.</h3>
            <p>Copy the emails, send them from your own inbox, and follow along as dealers compete for you.</p>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ─── Playbook (tabs) ───────────────────────────────────────────────────────── */

const PLAYBOOK = [
  {
    n: '01', t: 'The payment trick', s: 'How they hide the real price',
    them: { h: 'Steers you to a monthly payment',
            p: "Stretch the loan, soften the number — and suddenly you're haggling over $20 a month instead of $4,000 on the price." },
    you: { h: 'Talk total price, not payments',
           p: 'Your emails keep bringing it back to the out-the-door price — the only number that decides what you actually pay.' },
  },
  {
    n: '02', t: 'The emotional read', s: 'Why they let you fall in love',
    them: { h: "Reads that you're already attached",
            p: 'You pictured yourself driving it home before you parked. A good salesperson sees that in the first thirty seconds.' },
    you: { h: 'Decide your limit beforehand',
           p: 'You arrive with local price benchmarks and a walk-away number already set — so excitement never runs the deal.' },
  },
  {
    n: '03', t: 'The finance office', s: 'Where surprise fees appear',
    them: { h: 'Adds fees and warranties at signing',
            p: "The finance desk is where the real markup lives — tucked into line items and add-ons you've never been shown." },
    you: { h: 'Know every line by name',
           p: 'We tell you exactly which charges to question, so you catch each one before you sign anything.' },
  },
]

function Playbook() {
  const [active, setActive] = useState(0)
  const current = PLAYBOOK[active]
  return (
    <section id="playbook" className="band">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">The dealer&apos;s playbook</span>
          <h2>They&apos;ve done this thousands of times. You&apos;ve done it twice.</h2>
          <p>
            Salespeople train for months on a handful of moves. Here&apos;s each one they&apos;ll
            try — and exactly what you&apos;ll do instead. We&apos;ve already written the words for you.
          </p>
        </div>
        <div className="pb">
          <div className="pb-tabs" role="tablist">
            {PLAYBOOK.map((p, i) => (
              <button
                key={p.n}
                role="tab"
                aria-selected={active === i}
                className={`pb-tab ${active === i ? 'active' : ''}`}
                onClick={() => setActive(i)}
              >
                <span className="pb-n">{p.n}</span>
                <span className="pb-t">{p.t}</span>
                <span className="pb-s">{p.s}</span>
              </button>
            ))}
          </div>
          <div className="pb-stage">
            <div className="pb-panel active" key={active}>
              <div className="pb-move them">
                <div className="lab"><span className="dot" />What the dealer does</div>
                <h3>{current.them.h}</h3>
                <p>{current.them.p}</p>
              </div>
              <span className="pb-arrow">↓</span>
              <div className="pb-move you">
                <div className="lab"><span className="dot" />What you&apos;ll do instead</div>
                <h3>{current.you.h}</h3>
                <p>{current.you.p}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ─── The Math (count-up) ───────────────────────────────────────────────────── */

function TheMath() {
  const { ref, inView } = useInView<HTMLDivElement>(0.4)
  const savings = useCountUp(3900, inView)
  const cost    = useCountUp(50,   inView)
  return (
    <section id="cost">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">The math</span>
          <h2>$50 in. Thousands out.</h2>
          <p>The dealership model adds thousands to a new car before anyone mentions add-ons. Here&apos;s the spread, to scale.</p>
        </div>
        <div ref={ref} className={`cost ${inView ? 'go' : ''}`}>
          <div className="gauge">
            <div className="track">
              <span className="fill" />
              <span className="you-mark" />
            </div>
            <div className="labels">
              <span className="b">$50 — your cost</span>
              <span>$3,934–$4,992 — dealership overhead</span>
            </div>
          </div>
          <div className="nums">
            <div className="stat big">
              <div className="v">${savings.toLocaleString()}{inView && savings >= 3900 ? '+' : ''}</div>
              <div className="k">Typical savings buyers see</div>
            </div>
            <div className="stat">
              <div className="v">${cost.toLocaleString()}</div>
              <div className="k">Your one-time cost</div>
            </div>
          </div>
          <p className="src">
            Source: International Center for Law &amp; Economics (ICLE), 2024 — overhead, lot inventory &amp; franchise rules,
            before add-ons or financing markups.
          </p>
        </div>
      </div>
    </section>
  )
}

/* ─── Pricing Modal (preserved from previous flow, restyled) ────────────────── */

function PricingModal({ open, onClose, result }: { open: boolean; onClose: () => void; result: PreviewResult | null }) {
  if (!open) return null
  const intakeUrl = result
    ? `/intake?make=${encodeURIComponent(result.make)}&model=${encodeURIComponent(result.model)}` +
      (result.trim ? `&trim=${encodeURIComponent(result.trim)}` : '') +
      `&year=${encodeURIComponent(result.year)}`
    : '/intake'
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal-card" onClick={e => e.stopPropagation()}>
        <div style={{ padding: '28px 30px', borderBottom: '1px solid var(--line)' }}>
          <div className="eyebrow">Confirm your deal</div>
          <h3 style={{ fontSize: 22, fontWeight: 800, marginTop: 8, letterSpacing: '-.02em' }}>
            {result?.year} {result?.make} {result?.model}{result?.trim ? ` ${result.trim}` : ''}
          </h3>
          <p style={{ color: 'var(--ink-2)', fontSize: 14.5, marginTop: 6 }}>
            ~{result?.estimatedVehicleCount.toLocaleString()} vehicles at {result?.dealerCount} dealerships near {result?.zipCode}.
          </p>
        </div>
        <div style={{ padding: '24px 30px 28px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Link href={intakeUrl} className="btn btn-blue wide" style={{ justifyContent: 'center' }}>
            Get started — $50 →
          </Link>
          <button type="button" onClick={onClose} className="btn btn-line wide" style={{ justifyContent: 'center' }}>
            Back
          </button>
        </div>
      </div>
    </div>
  )
}

/* ─── Where to start (Heritage) ─────────────────────────────────────────────── */

function WhereToStart() {
  const [mode, setMode] = useState<'know' | 'looking'>('know')

  // ── "I know what I want" — cascading taxonomy dropdowns ──
  const [knowForm, setKnowForm] = useState({
    make: '', model: '', trim: '', year: new Date().getFullYear().toString(), zipCode: '',
  })
  const [makes,  setMakes]  = useState<TaxonomyItem[]>([])
  const [models, setModels] = useState<TaxonomyItem[]>([])
  const [trims,  setTrims]  = useState<TaxonomyItem[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [loadingTrims,  setLoadingTrims]  = useState(false)
  const [previewResult, setPreviewResult]   = useState<PreviewResult | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError]     = useState('')
  const [showModal, setShowModal]           = useState(false)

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

  const yearOptions = Array.from({ length: 27 }, (_, i) => (new Date().getFullYear() + 1 - i).toString())

  const handleKnowSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setPreviewLoading(true); setPreviewError(''); setPreviewResult(null)
    try {
      const t = trimStrings(knowForm)
      const qs = new URLSearchParams({ make: t.make, model: t.model, year: t.year, zipCode: t.zipCode })
      if (t.trim) qs.set('trim', t.trim)
      const res = await fetch(`${API_URL}/api/search/preview?${qs.toString()}`)
      if (!res.ok) throw new Error('Search failed')
      const data: PreviewResult = await res.json()
      if (data.dealerCount === 0) {
        setPreviewError('No dealerships found near that zip code. Try a nearby zip or adjust the trim/year.')
        return
      }
      setPreviewResult(data)
      setShowModal(true)
    } catch {
      setPreviewError('Search unavailable right now. You can still proceed directly to the deal form.')
    } finally {
      setPreviewLoading(false)
    }
  }

  // ── "I'm still looking" — discover handoff ──
  const [lookForm, setLookForm] = useState({ bodyType: '', budget: '', zipCode: '', condition: 'new' })
  const buildLookingUrl = () => {
    const parts: string[] = []
    if (lookForm.condition)            parts.push(lookForm.condition)
    if (lookForm.bodyType.trim())      parts.push(lookForm.bodyType.trim())
    if (lookForm.budget.trim())        parts.push(`under $${lookForm.budget.trim().replace(/[^0-9]/g, '')}`)
    if (lookForm.zipCode.trim())       parts.push(`near ${lookForm.zipCode.trim()}`)
    const q = parts.join(' ')
    return q ? `/discover?q=${encodeURIComponent(q)}` : '/discover'
  }

  return (
    <>
      <section id="start" className="band start-h">
        <div className="wrap">
          <div className="sec-head">
            <span className="eyebrow">Where to start</span>
            <h2>Already have a car in mind?</h2>
            <p>Either way works. Pick the one that sounds like you — we&apos;ll take it from there.</p>
          </div>

          <div className="seg" role="tablist">
            <button
              role="tab"
              aria-selected={mode === 'know'}
              className={`seg-btn ${mode === 'know' ? 'active' : ''}`}
              onClick={() => setMode('know')}
            >
              I know what I want
            </button>
            <button
              role="tab"
              aria-selected={mode === 'looking'}
              className={`seg-btn ${mode === 'looking' ? 'active' : ''}`}
              onClick={() => setMode('looking')}
            >
              I&apos;m still looking
            </button>
          </div>

          <div className="start-panel">
            {/* "know" pane */}
            <div className={`sp-pane ${mode === 'know' ? 'active' : ''}`}>
              <div className="sp-copy">
                <h3>Take me straight to the emails</h3>
                <p>You&apos;ve got a specific make, model, and year in mind. Tell us what it is and we&apos;ll build your negotiation emails right away.</p>
              </div>
              <form className="sp-form" onSubmit={handleKnowSubmit}>
                <div className="frow three">
                  <div className="fld">
                    <label htmlFor="know-make">Make</label>
                    <select
                      id="know-make"
                      required
                      disabled={makes.length === 0}
                      value={knowForm.make}
                      onChange={e => setKnowForm(f => ({ ...f, make: e.target.value, model: '', trim: '' }))}
                    >
                      <option value="">{makes.length === 0 ? 'Loading…' : 'Select'}</option>
                      {[...makes].sort((a, b) => a.name.localeCompare(b.name)).map(m =>
                        <option key={m.name} value={m.name}>{m.name}</option>
                      )}
                    </select>
                  </div>
                  <div className="fld">
                    <label htmlFor="know-model">Model</label>
                    <select
                      id="know-model"
                      required
                      disabled={!knowForm.make || loadingModels}
                      value={knowForm.model}
                      onChange={e => setKnowForm(f => ({ ...f, model: e.target.value, trim: '' }))}
                    >
                      <option value="">
                        {!knowForm.make ? 'Pick make first' : loadingModels ? 'Loading…' : models.length === 0 ? 'No models' : 'Select'}
                      </option>
                      {[...models].sort((a, b) => a.name.localeCompare(b.name)).map(m =>
                        <option key={m.name} value={m.name}>{m.name}</option>
                      )}
                    </select>
                  </div>
                  <div className="fld">
                    <label htmlFor="know-year">Year</label>
                    <select
                      id="know-year"
                      required
                      value={knowForm.year}
                      onChange={e => setKnowForm(f => ({ ...f, year: e.target.value }))}
                    >
                      {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                </div>
                <div className="frow">
                  <div className="fld">
                    <label htmlFor="know-trim">Trim (optional)</label>
                    <select
                      id="know-trim"
                      disabled={!knowForm.model || loadingTrims}
                      value={knowForm.trim}
                      onChange={e => setKnowForm(f => ({ ...f, trim: e.target.value }))}
                    >
                      <option value="">
                        {!knowForm.model ? 'Pick model first' : loadingTrims ? 'Loading…' : 'Any trim'}
                      </option>
                      {[...trims].sort((a, b) => a.name.localeCompare(b.name)).map(t =>
                        <option key={t.name} value={t.name}>{t.name}</option>
                      )}
                    </select>
                  </div>
                  <div className="fld">
                    <label htmlFor="know-zip">Zip code</label>
                    <input
                      id="know-zip"
                      required
                      inputMode="numeric"
                      placeholder="90210"
                      value={knowForm.zipCode}
                      onChange={e => setKnowForm(f => ({ ...f, zipCode: e.target.value }))}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-blue wide" disabled={previewLoading}>
                  {previewLoading ? 'Checking…' : 'Build my emails →'}
                </button>
                {previewError && <p className="start-error">{previewError}</p>}
                {previewResult && !showModal && (
                  <div className="start-result">
                    <div className="ok">
                      ~{previewResult.estimatedVehicleCount.toLocaleString()} {previewResult.make}{' '}
                      {previewResult.model}{previewResult.trim ? ` ${previewResult.trim}` : ''}s at{' '}
                      {previewResult.dealerCount} dealership{previewResult.dealerCount !== 1 ? 's' : ''} near {previewResult.zipCode}.
                    </div>
                    <div className="sub">Ready to send the first email? Continue for $50.</div>
                    <button
                      type="button"
                      onClick={() => setShowModal(true)}
                      className="btn btn-blue"
                      style={{ marginTop: 14 }}
                    >
                      Get started — $50 →
                    </button>
                  </div>
                )}
              </form>
            </div>

            {/* "looking" pane */}
            <div className={`sp-pane ${mode === 'looking' ? 'active' : ''}`}>
              <div className="sp-copy">
                <h3>Help me find the right car</h3>
                <p>You&apos;ve got a budget and a rough idea. We&apos;ll show you what&apos;s available near you — plus smarter alternatives you might&apos;ve missed.</p>
              </div>
              <form
                className="sp-form"
                onSubmit={e => { e.preventDefault(); window.location.href = buildLookingUrl() }}
              >
                <div className="frow">
                  <div className="fld">
                    <label htmlFor="look-body">Body type</label>
                    <input
                      id="look-body"
                      placeholder="SUV"
                      value={lookForm.bodyType}
                      onChange={e => setLookForm(f => ({ ...f, bodyType: e.target.value }))}
                    />
                  </div>
                  <div className="fld">
                    <label htmlFor="look-budget">Budget</label>
                    <input
                      id="look-budget"
                      placeholder="35000"
                      inputMode="numeric"
                      value={lookForm.budget}
                      onChange={e => setLookForm(f => ({ ...f, budget: e.target.value }))}
                    />
                  </div>
                  <div className="fld">
                    <label htmlFor="look-zip">Zip</label>
                    <input
                      id="look-zip"
                      placeholder="90210"
                      inputMode="numeric"
                      value={lookForm.zipCode}
                      onChange={e => setLookForm(f => ({ ...f, zipCode: e.target.value }))}
                    />
                  </div>
                  <div className="fld">
                    <label htmlFor="look-cond">New or used</label>
                    <select
                      id="look-cond"
                      value={lookForm.condition}
                      onChange={e => setLookForm(f => ({ ...f, condition: e.target.value }))}
                    >
                      <option value="new">New</option>
                      <option value="used">Used</option>
                      <option value="cpo">Certified pre-owned</option>
                    </select>
                  </div>
                </div>
                <button type="submit" className="btn btn-blue wide">See what&apos;s available →</button>
              </form>
            </div>
          </div>
        </div>
      </section>
      <PricingModal open={showModal} onClose={() => setShowModal(false)} result={previewResult} />
    </>
  )
}

/* ─── Pricing ───────────────────────────────────────────────────────────────── */

const PRICING_FEATURES = [
  'Live inventory search across 84,000+ dealers',
  'Smart alternative suggestions for your budget',
  'Current incentives and local price benchmarks',
  'A personalized first email to send',
  'Follow-up, pushback, and closing emails',
  'A counteroffer email for when dealers reply',
  'A list of nearby dealers with contact info',
]

function Pricing() {
  return (
    <section id="price">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">Pricing</span>
          <h2>One flat fee. No catch.</h2>
          <p>No subscription, no commission on your savings. When the email comes from your inbox, dealers see a real buyer — and answer like it.</p>
        </div>
        <div className="price">
          <div className="pl">
            <div className="amt">$50</div>
            <div className="per">per vehicle · one-time</div>
            <p className="note">Every dollar you save stays with you. We don&apos;t take a cut — we just hand you the homework and the words.</p>
          </div>
          <div className="pr2">
            <ul>
              {PRICING_FEATURES.map(f => (
                <li key={f}><span className="ck">✓</span> {f}</li>
              ))}
            </ul>
            <div className="cr">
              <button
                type="button"
                className="btn btn-blue"
                onClick={() => document.getElementById('start')?.scrollIntoView({ behavior: 'smooth' })}
              >
                Get started — $50
              </button>
              <span className="note-inline">No account required.</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ─── Footer ────────────────────────────────────────────────────────────────── */

function Footer() {
  return (
    <footer>
      <div className="wrap foot">
        <a className="brand" href="#"><span className="mark" /> OutTheDoorDeals</a>
        <span className="s">© 2026 · Not affiliated with any dealership · support@outthedoordeals.com</span>
      </div>
    </footer>
  )
}

/* ─── Page ──────────────────────────────────────────────────────────────────── */

export default function Page() {
  return (
    <main>
      <Hero />
      <HowItWorks />
      <Playbook />
      <TheMath />
      <WhereToStart />
      <Pricing />
      <Footer />
    </main>
  )
}
