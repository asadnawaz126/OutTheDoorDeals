/* eslint-disable @next/next/no-img-element */
'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

/* ─── Types (mirror backend) ──────────────────────────────────────────────── */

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
  dealerId: string | null
  dealerName: string | null
  dealerAddress: string | null
  dealerDistance: number | null
  imageUrl: string | null
  daysOnMarket: number | null
  source: string | null
  priceReadLabel: string | null
  priceReadTone: 'over' | 'fair' | 'under' | null
}
type ListingDetail = { listing: CarListing; specs: Record<string, unknown> }

type DealPackage = {
  leadId: string
  carSummary: string
  msrp: number
  fairMarketPrice: number
  targetPrice: number
  walkAwayPrice: number
  scriptInitialOutreach: string
  scriptPushback: string
  scriptLeverageOffer: string
  scriptFinalClose: string
  scriptFinanceOffice?: string
}

type DealerRow = {
  dealerId: string
  name:     string
  address:  string
  phone:    string | null
  website:  string | null
  email:    string | null
  emailSource: 'marketcheck' | 'not_found'
}

type Step = 1 | 2 | 3 | 'gen' | 'ready'
type PayType = 'cash' | 'finance' | 'lease'

const usd = (n: number | null | undefined) =>
  n == null ? '—' : `$${Math.round(n).toLocaleString()}`

/* ─── Page ────────────────────────────────────────────────────────────────── */

export default function BuildEmailsPage({ params }: { params: { vin: string } }) {
  const { vin } = params

  // Car lookup (drives the order summary + lead payload).
  const [detail, setDetail] = useState<ListingDetail | null>(null)
  const [loadErr, setLoadErr] = useState('')
  useEffect(() => {
    let cancelled = false
    fetch(`${API}/api/listings/${encodeURIComponent(vin)}`)
      .then(async res => {
        if (cancelled) return
        if (!res.ok) { setLoadErr('We could not load this listing. Try again from the search results.'); return }
        setDetail(await res.json())
      })
      .catch(() => { if (!cancelled) setLoadErr('Network error loading the listing.') })
    return () => { cancelled = true }
  }, [vin])

  // Wizard state
  const [step, setStep] = useState<Step>(1)
  const [pay,         setPay]         = useState<PayType>('cash')
  const [timeline,    setTimeline]    = useState('this_week')
  const [hasTradeIn,  setHasTradeIn]  = useState(false)
  const [zip,         setZip]         = useState('')
  const [targetOTD,   setTargetOTD]   = useState('')
  const [firstName,   setFirstName]   = useState('')
  const [lastName,    setLastName]    = useState('')
  const [email,       setEmail]       = useState('')
  const [phone,       setPhone]       = useState('')

  // Prefill ZIP from the dealer address (last token is typically a 5-digit ZIP) so the
  // user only types it themselves if they want a different shipping/delivery area.
  useEffect(() => {
    if (!detail || zip) return
    const addr = detail.listing.dealerAddress
    const m = addr ? addr.match(/\b(\d{5})\b/) : null
    if (m) setZip(m[1])
  }, [detail, zip])

  // Generation result
  const [deal, setDeal] = useState<DealPackage | null>(null)
  const [dealers, setDealers] = useState<DealerRow[]>([])
  const [genError, setGenError] = useState('')

  const goNext = (s: Step) => { setStep(s); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  const handlePay = async () => {
    if (!detail) return
    setStep('gen')
    setGenError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
    await runGenerate(detail.listing, { pay, timeline, hasTradeIn, zip, targetOTD, firstName, lastName, email, phone },
                     { setDeal, setDealers, onError: setGenError, onDone: () => goNext('ready') })
  }

  return (
    <div className="page-bg">
      <BuildHeader />
      <div className="be-wrap">
        <Stepper step={step} />

        {/* Steps 1-3: form + sticky summary */}
        {(step === 1 || step === 2 || step === 3) && (
          <div className="flow">
            <div>
              {step === 1 && (
                <Step1 {...{ pay, setPay, timeline, setTimeline, hasTradeIn, setHasTradeIn,
                              zip, setZip, targetOTD, setTargetOTD, goNext }} />
              )}
              {step === 2 && (
                <Step2 {...{ firstName, setFirstName, lastName, setLastName, email, setEmail,
                              phone, setPhone, goNext }} />
              )}
              {step === 3 && (
                <Step3 {...{ goNext, onPay: handlePay, listing: detail?.listing ?? null }} />
              )}
            </div>
            <Summary listing={detail?.listing ?? null} loadErr={loadErr} />
          </div>
        )}

        {/* Step 4a: generating */}
        {step === 'gen' && <Generating error={genError} />}

        {/* Step 4b: ready */}
        {step === 'ready' && deal && detail && (
          <Ready
            listing={detail.listing}
            deal={deal}
            dealers={dealers}
            buyerName={firstName.trim() || 'there'}
            pay={pay}
            zip={zip}
          />
        )}
      </div>
    </div>
  )
}

/* ─── Header ──────────────────────────────────────────────────────────────── */

function BuildHeader() {
  return (
    <header className="nav solid">
      <div className="be-wrap nav-in">
        <Link href="/" className="brand"><span className="mark" /> OutTheDoorDeals</Link>
        <div className="be-nav-right">
          <span className="secure" aria-label="Secure checkout">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M7 1l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V3l5-2z" stroke="#8592b3" strokeWidth="1.3" fill="none"/>
            </svg>
            Secure checkout
          </span>
          <Link href="javascript:history.back()" onClick={e => { e.preventDefault(); history.back() }}>← Back to listing</Link>
        </div>
      </div>
    </header>
  )
}

/* ─── Stepper ─────────────────────────────────────────────────────────────── */

function Stepper({ step }: { step: Step }) {
  const cur = step === 'gen' || step === 'ready' ? 4 : step
  const items = [
    { n: 1, label: 'Your deal' },
    { n: 2, label: 'You' },
    { n: 3, label: 'Checkout' },
    { n: 4, label: 'Your emails' },
  ]
  return (
    <div className="stepper" aria-label="Build progress">
      {items.map((it, idx) => (
        <div key={it.n} style={{ display: 'flex', alignItems: 'center' }}>
          <div
            className={`stp ${it.n === cur ? 'active' : ''} ${it.n < cur ? 'done' : ''}`}
            aria-current={it.n === cur ? 'step' : undefined}
          >
            <span className="dot">{it.n < cur ? '✓' : it.n}</span>
            <span className="nm">{it.label}</span>
          </div>
          {idx < items.length - 1 && <div className={`stp-line ${it.n < cur ? 'fill' : ''}`} />}
        </div>
      ))}
    </div>
  )
}

/* ─── Step 1 — Your deal ──────────────────────────────────────────────────── */

function Step1(p: {
  pay: PayType; setPay: (v: PayType) => void
  timeline: string; setTimeline: (v: string) => void
  hasTradeIn: boolean; setHasTradeIn: (v: boolean) => void
  zip: string; setZip: (v: string) => void
  targetOTD: string; setTargetOTD: (v: string) => void
  goNext: (s: Step) => void
}) {
  const ok = p.zip.trim().length >= 5
  return (
    <section className="be-panel">
      <h1 className="step-h">Let&apos;s build your emails.</h1>
      <p className="step-sub">
        A few quick details so your emails are tailored to your exact situation — the more accurate this is, the sharper your leverage.
      </p>
      <div className="fgrid">
        <div className="fld full">
          <label>How are you paying?</label>
          <div className="seg-pay" role="radiogroup" aria-label="Payment method">
            {(['cash', 'finance', 'lease'] as PayType[]).map(v => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={p.pay === v}
                className={p.pay === v ? 'on' : ''}
                onClick={() => p.setPay(v)}
              >{v[0].toUpperCase() + v.slice(1)}</button>
            ))}
          </div>
        </div>
        <div className="fld">
          <label htmlFor="bf-timeline">Timeline</label>
          <select id="bf-timeline" value={p.timeline} onChange={e => p.setTimeline(e.target.value)}>
            <option value="this_week">Ready to buy this week</option>
            <option value="this_month">In the next 2–4 weeks</option>
            <option value="just_browsing">Just researching</option>
          </select>
        </div>
        <div className="fld">
          <label htmlFor="bf-trade">Trading in a car?</label>
          <select
            id="bf-trade"
            value={p.hasTradeIn ? 'yes' : 'no'}
            onChange={e => p.setHasTradeIn(e.target.value === 'yes')}
          >
            <option value="no">No trade-in</option>
            <option value="yes">Yes — I have a trade</option>
          </select>
        </div>
        <div className="fld">
          <label htmlFor="bf-zip">Your ZIP</label>
          <input id="bf-zip" inputMode="numeric" placeholder="75407"
                 value={p.zip} onChange={e => p.setZip(e.target.value)} />
        </div>
        <div className="fld">
          <label htmlFor="bf-target">Target out-the-door <span className="opt">(optional)</span></label>
          <input id="bf-target" inputMode="decimal" placeholder="$38,000"
                 value={p.targetOTD} onChange={e => p.setTargetOTD(e.target.value)} />
        </div>
      </div>
      <div className="step-nav">
        <button type="button" className="btn btn-ghost" onClick={() => history.back()}>← Back</button>
        <span className="spacer" />
        <button type="button" className="btn btn-blue" disabled={!ok} onClick={() => p.goNext(2)}>Continue →</button>
      </div>
    </section>
  )
}

/* ─── Step 2 — You ────────────────────────────────────────────────────────── */

function Step2(p: {
  firstName: string; setFirstName: (v: string) => void
  lastName: string; setLastName: (v: string) => void
  email: string; setEmail: (v: string) => void
  phone: string; setPhone: (v: string) => void
  goNext: (s: Step) => void
}) {
  const ok = p.firstName.trim() && p.lastName.trim() && /\S+@\S+\.\S+/.test(p.email)
  return (
    <section className="be-panel">
      <h1 className="step-h">Where should dealers reply?</h1>
      <p className="step-sub">
        Your emails send from <b>your own inbox</b> — we write them, you hit send. So dealers see a real, ready buyer, and you stay in control of every message.
      </p>
      <div className="fgrid">
        <div className="fld">
          <label htmlFor="bf-fn">First name</label>
          <input id="bf-fn" placeholder="Alex" value={p.firstName} onChange={e => p.setFirstName(e.target.value)} />
        </div>
        <div className="fld">
          <label htmlFor="bf-ln">Last name</label>
          <input id="bf-ln" placeholder="Rivera" value={p.lastName} onChange={e => p.setLastName(e.target.value)} />
        </div>
        <div className="fld full">
          <label htmlFor="bf-em">Your email <span className="opt">(where we deliver your scripts)</span></label>
          <input id="bf-em" type="email" placeholder="alex@email.com" value={p.email} onChange={e => p.setEmail(e.target.value)} />
        </div>
        <div className="fld full">
          <label htmlFor="bf-ph">Phone <span className="opt">(optional — only if you want dealers to call)</span></label>
          <input id="bf-ph" type="tel" placeholder="(214) 555-0148" value={p.phone} onChange={e => p.setPhone(e.target.value)} />
        </div>
      </div>
      <div className="step-nav">
        <button type="button" className="btn btn-ghost" onClick={() => p.goNext(1)}>← Back</button>
        <span className="spacer" />
        <button type="button" className="btn btn-blue" disabled={!ok} onClick={() => p.goNext(3)}>Continue →</button>
      </div>
    </section>
  )
}

/* ─── Step 3 — Checkout (mock) ────────────────────────────────────────────── */

function Step3(p: { goNext: (s: Step) => void; onPay: () => void; listing: CarListing | null }) {
  const over = p.listing?.priceReadTone === 'over' && p.listing?.priceReadLabel
  return (
    <section className="be-panel">
      <h1 className="step-h">One flat fee. Then the emails are yours.</h1>
      <p className="step-sub">$50, one time, for this vehicle. No subscription, and we never take a cut of what you save.</p>

      <div className="demo-note">
        Internal demo — Stripe checkout isn&apos;t wired yet. Click <b>Pay $50</b> to generate your emails without being charged.
      </div>

      <div className="fgrid">
        <div className="fld full">
          <label htmlFor="bf-card">Card number</label>
          <input id="bf-card" placeholder="1234 5678 9012 3456" autoComplete="off" />
        </div>
        <div className="fld">
          <label htmlFor="bf-exp">Expiry</label>
          <input id="bf-exp" placeholder="MM / YY" autoComplete="off" />
        </div>
        <div className="fld">
          <label htmlFor="bf-cvc">CVC</label>
          <input id="bf-cvc" placeholder="123" autoComplete="off" />
        </div>
        <div className="fld full">
          <label htmlFor="bf-cname">Name on card</label>
          <input id="bf-cname" placeholder="Alex Rivera" autoComplete="off" />
        </div>
      </div>

      <ul className="incl">
        <li><span className="ck">✓</span> 4 ready-to-send emails: outreach, counteroffer, fee pushback &amp; closing</li>
        <li>
          <span className="ck">✓</span>
          Tailored to your car{over ? `, your ZIP, and the ${p.listing!.priceReadLabel} gap on this listing` : ' and ZIP'}
        </li>
        <li><span className="ck">✓</span> A nearby dealer list so you can make them compete</li>
      </ul>

      <div className="step-nav">
        <button type="button" className="btn btn-ghost" onClick={() => p.goNext(2)}>← Back</button>
        <span className="spacer" />
        <button type="button" className="btn btn-blue" onClick={p.onPay}>Pay $50 &amp; build my emails →</button>
      </div>
    </section>
  )
}

/* ─── Order summary (sticky, steps 1-3) ───────────────────────────────────── */

function Summary({ listing, loadErr }: { listing: CarListing | null; loadErr: string }) {
  if (loadErr) {
    return (
      <aside className="summary">
        <div className="sum-in">
          <p style={{ color: 'var(--ink-2)', fontSize: 14 }}>{loadErr}</p>
        </div>
      </aside>
    )
  }
  if (!listing) {
    return (
      <aside className="summary">
        <div className="sum-in">
          <p style={{ color: 'var(--muted)', fontSize: 14 }}>Loading car…</p>
        </div>
      </aside>
    )
  }
  const condPin =
    (listing.condition ?? 'used').toLowerCase() === 'new' ? 'New' :
    (listing.condition ?? 'used').toLowerCase() === 'cpo' ? 'Certified' : 'Used'
  const tone = listing.priceReadTone
  return (
    <aside className="summary">
      <div className="sum-photo">
        {listing.imageUrl
          ? <img src={listing.imageUrl} alt={`${listing.year} ${listing.make} ${listing.model}`} />
          : <span className="g" />}
        <span className="pin">{condPin}</span>
      </div>
      <div className="sum-in">
        <h3>{listing.year} {listing.make} {listing.model}{listing.trim ? ` ${listing.trim}` : ''}</h3>
        <div className="sum-price">
          <b>{usd(listing.price)}</b>
          {listing.msrp != null && <span className="m">MSRP {usd(listing.msrp)}</span>}
        </div>
        {tone && listing.priceReadLabel && (
          <span className={`sum-read ${tone}`}>
            <span className="d" />{listing.priceReadLabel}
          </span>
        )}
        <div className="sum-div" />
        <div className="sum-line"><span>OutTheDoorDeals emails</span><span>$50.00</span></div>
        <div className="sum-line"><span>Dealer commission</span><span>$0.00</span></div>
        <div className="sum-line"><span>Subscription</span><span>None</span></div>
        <div className="sum-line total"><span>Total today</span><b>$50</b></div>
        <p className="sum-note">
          {listing.dealerName ?? 'Dealer'}
          {listing.dealerDistance != null ? ` · ${Math.round(listing.dealerDistance)} mi` : ''}
          {' · VIN '}{listing.vin}
        </p>
      </div>
    </aside>
  )
}

/* ─── Generating screen ───────────────────────────────────────────────────── */

const GEN_STEPS = [
  'Pulling live pricing in your area',
  'Checking current manufacturer incentives',
  'Comparing this listing to MSRP & market',
  'Writing your 4 negotiation emails',
]

function Generating({ error }: { error: string }) {
  const [active, setActive] = useState(0)
  useEffect(() => {
    // Tick the on-screen checklist while the backend works. The real "done"
    // signal is the lead response — once it lands we navigate to 'ready'.
    const id = setInterval(() => setActive(a => Math.min(a + 1, GEN_STEPS.length - 1)), 2200)
    return () => clearInterval(id)
  }, [])
  if (error) {
    return (
      <div className="gen">
        <h2>Couldn&apos;t build your emails</h2>
        <p className="gsub">{error}</p>
        <p style={{ marginTop: 14 }}>
          <button type="button" className="btn btn-blue" onClick={() => history.back()}>Try again</button>
        </p>
      </div>
    )
  }
  return (
    <div className="gen" aria-live="polite">
      <div className="ring" />
      <h2>Building your emails…</h2>
      <p className="gsub">Pulling the latest local pricing and writing your scripts. About 15 seconds.</p>
      <div className="gen-steps">
        {GEN_STEPS.map((s, i) => (
          <div key={s} className={`gen-step ${i < active ? 'done' : i === active ? 'active' : ''}`}>
            <span className="ic">✓</span>{s}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ─── Ready view ──────────────────────────────────────────────────────────── */

type EmailDef = {
  key: 'initial' | 'leverage' | 'pushback' | 'close'
  name: string
  tag:  string   // "Email N of 4 · subtitle"
  hint: string   // strategy hintbar (HTML allowed)
  to:   string
  subj: string
  body: string   // raw text from backend
}

function Ready({
  listing, deal, dealers, buyerName, pay, zip,
}: {
  listing: CarListing
  deal: DealPackage
  dealers: DealerRow[]
  buyerName: string
  pay: PayType
  zip: string
}) {
  const fullVehicle = `${listing.year} ${listing.make} ${listing.model}${listing.trim ? ` ${listing.trim}` : ''}`
  const emails: EmailDef[] = useMemo(() => [
    {
      key: 'initial',
      name: 'Initial outreach',
      tag:  'Email 1 of 4 · Send first',
      hint: 'Send this to <b>several dealers at once</b>. Whoever replies lowest sets your anchor.',
      to:   `Internet sales · nearby dealers near ${zip || 'you'}`,
      subj: `${fullVehicle} — your best out-the-door price?`,
      body: deal.scriptInitialOutreach,
    },
    {
      key: 'leverage',
      name: 'Counteroffer',
      tag:  'Email 2 of 4 · After a reply',
      hint: 'Use the <b>lowest quote you got</b> as leverage against the others. Drop it in the bracket.',
      to:   'A dealer who has replied',
      subj: `Re: ${fullVehicle}`,
      body: deal.scriptLeverageOffer,
    },
    {
      key: 'pushback',
      name: 'Pushback on fees',
      tag:  'Email 3 of 4 · Before you commit',
      hint: 'The finance office is where markups hide. Make them <b>itemize before</b> you walk in.',
      to:   'The dealer you intend to buy from',
      subj: `Re: ${fullVehicle} — itemized out-the-door`,
      body: deal.scriptPushback,
    },
    {
      key: 'close',
      name: 'Final close',
      tag:  'Email 4 of 4 · Lock it in',
      hint: 'Get the final number in writing with <b>no surprises at signing</b>.',
      to:   'The winning dealer',
      subj: `Ready to sign — ${fullVehicle}`,
      body: deal.scriptFinalClose,
    },
  ], [deal, fullVehicle, zip])

  const [current, setCurrent] = useState(0)
  const [sent, setSent] = useState<Set<number>>(new Set())
  const [toastMsg, setToastMsg] = useState('')
  const toastRef = useRef<number | null>(null)
  const showToast = (m: string) => {
    setToastMsg(m)
    if (toastRef.current) window.clearTimeout(toastRef.current)
    toastRef.current = window.setTimeout(() => setToastMsg(''), 1900)
  }

  const dealersRef = useRef<HTMLDivElement>(null)

  const e = emails[current]
  const plainBody = e.body.replace(/BUYER/g, buyerName)
  const fmtBody = formatBody(e.body, buyerName)

  const onCopy = async () => {
    const text = `Subject: ${e.subj}\n\n${plainBody}`
    try {
      await navigator.clipboard.writeText(text)
      showToast('Email copied to clipboard')
    } catch {
      showToast('Email copied')
    }
  }

  const onOpenMail = () => {
    // mailto: works as a fallback but can hit URL-length limits for long bodies.
    const href = `mailto:?subject=${encodeURIComponent(e.subj)}&body=${encodeURIComponent(plainBody)}`
    window.location.href = href
  }

  const onMarkSent = () => {
    setSent(prev => new Set(prev).add(current))
    showToast('Marked as sent — nice work')
    if (current < emails.length - 1) setCurrent(current + 1)
  }

  // Pay-type tail in case the F&I script is present and worth showing as a 5th item later.
  // For now we honor the design's 4-email rail; financeOffice is intentionally not surfaced.
  void pay

  return (
    <>
      <div className="ready-head">
        <span className="eye">✓ Your emails are ready</span>
        <h1>Sent from your inbox, {buyerName}.</h1>
        <p>
          Here are your four emails, in the order to send them. Copy the first, send it to the dealers below,
          and move down the list as they reply. Every number is already filled in.
        </p>
      </div>

      <div className="deliver">
        {/* Rail */}
        <nav className="rail" aria-label="Your emails">
          <div className="rail-h">Your emails · send in order</div>
          {emails.map((em, i) => (
            <button
              key={em.key}
              type="button"
              className={`email-item ${i === current ? 'on' : ''} ${sent.has(i) ? 'sent' : ''}`}
              onClick={() => setCurrent(i)}
              aria-current={i === current ? 'true' : undefined}
            >
              <span className="n">{sent.has(i) ? '✓' : i + 1}</span>
              <span>
                <span className="et">{em.name}</span>
                <span className="es">{em.tag.split(' · ')[1]}</span>
              </span>
            </button>
          ))}
          <div className="rail-div" />
          <button
            type="button"
            className="email-item"
            onClick={() => dealersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            <span className="n">★</span>
            <span>
              <span className="et">Nearby dealers</span>
              <span className="es">{dealers.length || 5} within reach</span>
            </span>
          </button>
        </nav>

        {/* Mail card */}
        <div className="mailcard">
          <div className="hintbar">
            <span className="ic">i</span>
            <span dangerouslySetInnerHTML={{ __html: e.hint }} />
          </div>
          <div className="mail-top">
            <div className="mail-tag">{e.tag}</div>
            <div className="mail-h">{e.name}</div>
          </div>
          <div className="mail-meta">
            <div className="mrow"><span className="mk">To</span><span className="mv">{e.to}</span></div>
            <div className="mrow"><span className="mk">Subject</span><span className="mv">{e.subj}</span></div>
          </div>
          <div className="mail-body" dangerouslySetInnerHTML={{ __html: fmtBody }} />
          <div className="mail-actions">
            <button type="button" className="btn btn-blue grow" onClick={onCopy}>Copy email</button>
            <button type="button" className="btn btn-soft"      onClick={onOpenMail}>Open in email app</button>
            <button type="button" className="btn btn-ghost"     onClick={onMarkSent}>Mark as sent</button>
          </div>
        </div>
      </div>

      {/* Dealers */}
      <div className="dealers-card" ref={dealersRef}>
        <h2>Nearby dealers to email</h2>
        <p className="dsub">Send your first email to several at once — competition is your leverage.</p>
        <div className="dlist">
          {dealers.length === 0 && (
            <p style={{ color: 'var(--muted)', fontSize: 14 }}>
              We couldn&apos;t pull a fresh dealer list — copy your email and send it to dealers from the search results page.
            </p>
          )}
          {dealers.map(d => (
            <div key={d.dealerId} className="drow">
              <div>
                <div className="dn">{d.name}</div>
                <div className="dmeta">
                  {d.phone ? `${d.phone} · ` : ''}
                  {d.email ? d.email : 'internet sales'}
                </div>
              </div>
              {d.address && <span className="dist" />}
              <button type="button" className="btn btn-soft dbtn" onClick={onCopy}>Add to email</button>
            </div>
          ))}
        </div>
      </div>

      {toastMsg && (
        <div className="toast show" role="status">
          <span className="ck">✓</span>
          <span>{toastMsg}</span>
        </div>
      )}
    </>
  )
}

/**
 * Highlight [bracketed] negotiation placeholders, substitute BUYER, escape HTML.
 * The result is injected via dangerouslySetInnerHTML so the `.var` chips render.
 */
function formatBody(raw: string, buyer: string): string {
  const escaped = raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/BUYER/g, escapeHtml(buyer))
  return escaped.replace(/\[([^\]]+)\]/g, (_m, inner) => `<span class="var">[${inner}]</span>`)
}
function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/* ─── Backend wiring ──────────────────────────────────────────────────────── */

type Buyer = {
  pay: PayType
  timeline: string
  hasTradeIn: boolean
  zip: string
  targetOTD: string
  firstName: string
  lastName: string
  email: string
  phone: string
}

async function runGenerate(
  listing: CarListing,
  buyer: Buyer,
  hooks: {
    setDeal:    (d: DealPackage) => void
    setDealers: (d: DealerRow[]) => void
    onError:    (msg: string) => void
    onDone:     () => void
  },
) {
  try {
    const target = parseTarget(buyer.targetOTD)
    // The backend's LeadRequest still has fields the new wizard doesn't collect
    // (budget, credit tier, lease term, etc). We fill them in with sensible
    // defaults so the existing generation pipeline still runs; the wizard's UX
    // intentionally hides them but they remain available to the backend.
    const payload = {
      make:           listing.make,
      model:          listing.model,
      trim:           listing.trim ?? '',
      year:           listing.year,
      condition:      (listing.condition ?? 'new').toLowerCase(),
      purchaseType:   buyer.pay,
      creditScoreTier: buyer.pay === 'finance' ? 'good' : null,
      loanTermMonths:  buyer.pay === 'finance' ? 60 : null,
      leaseTermMonths: buyer.pay === 'lease' ? 36 : null,
      preferredMileage: buyer.pay === 'lease' ? 12000 : null,
      budget:           target ?? (listing.price ?? listing.msrp ?? 40000),
      maxMonthlyPayment: null,
      zipCode:          buyer.zip.trim(),
      timeline:         buyer.timeline,
      hasTradeIn:       buyer.hasTradeIn,
      tradeInDetails:   '',
      customerName:     `${buyer.firstName.trim()} ${buyer.lastName.trim()}`.trim(),
      customerEmail:    buyer.email.trim(),
      customerPhone:    buyer.phone.trim() || null,
      vin:              listing.vin,
      listingSource:    listing.source ?? 'marketcheck',
    }

    // Fire dealer fetch in parallel with the (slow) lead generation.
    const dealersPromise = fetchDealers(listing, buyer.zip)

    const res = await fetch(`${API}/api/leads`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error((err as { error?: string }).error || `Generation failed (${res.status})`)
    }
    const deal = await res.json() as DealPackage
    hooks.setDeal(deal)
    hooks.setDealers(await dealersPromise)
    hooks.onDone()
  } catch (e) {
    hooks.onError(e instanceof Error ? e.message : 'Generation failed')
  }
}

async function fetchDealers(listing: CarListing, zip: string): Promise<DealerRow[]> {
  const z = zip.trim()
  if (!z) return []
  const qs = new URLSearchParams({
    make: listing.make,
    zipCode: z,
    radius: '50',
  })
  if (listing.model) qs.set('model', listing.model)
  if (listing.trim)  qs.set('trim',  listing.trim)
  if (listing.year)  qs.set('year',  String(listing.year))
  try {
    const r = await fetch(`${API}/api/dealers?${qs.toString()}`)
    if (!r.ok) return []
    return await r.json() as DealerRow[]
  } catch {
    return []
  }
}

function parseTarget(s: string): number | null {
  if (!s) return null
  const cleaned = s.replace(/[^0-9.]/g, '')
  const n = parseFloat(cleaned)
  return isFinite(n) && n > 0 ? n : null
}
