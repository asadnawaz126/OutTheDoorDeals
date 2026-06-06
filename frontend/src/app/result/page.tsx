'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Header from '@/components/Header'
import Footer from '@/components/Footer'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

type LeaseProgram = {
  moneyFactor: number
  residualPercent: number
  acquisitionFee: number
  advertisedPayment: string | null
  termMonths: number
  annualMiles: number
  notes: string | null
}

type FinanceProgram = {
  advertisedApr: number
  advertisedTermMonths: number
  creditTierRequired: string
  mutuallyExclusiveWithCashBack: boolean
  notes: string | null
}

type DealContext = {
  nationalIncentives: string[]
  regionalDeals: string[]
  marketBenchmark: string
  stackableIncentives: string[]
  leaseProgram: LeaseProgram | null
  financeProgram: FinanceProgram | null
  researchSummary: string
  researchedAt: string
}

type DealPackage = {
  leadId: string
  carSummary: string
  purchaseType: string
  dealContext: DealContext | null

  msrp: number
  fairMarketPrice: number
  targetPrice: number
  walkAwayPrice: number
  pricingRationale: string

  // Finance
  targetApr?: number
  maxAcceptableApr?: number
  aprRationale?: string

  // Lease
  targetCapCost?: number
  targetMonthlyPayment?: number
  maxMoneyFactor?: number
  residualPercent?: number
  acquisitionFee?: number

  negotiationStrategy: string
  scriptInitialOutreach: string
  scriptPushback: string
  scriptLeverageOffer: string
  scriptFinalClose: string
  scriptFinanceOffice?: string

  redFlags: string[]
  proTips: string[]
}

type Dealer = {
  dealerId: string
  name: string
  address: string
  phone: string | null
  website: string | null
  email: string | null
  emailSource: 'marketcheck' | 'not_found'
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)

const fmtApr = (n: number) => `${n.toFixed(2)}%`

function ScriptCard({ title, script, color }: { title: string; script: string; color: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(script)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className={`border-l-4 ${color} bg-white rounded-lg p-5 shadow-sm`}>
      <div className="flex justify-between items-start mb-3">
        <h3 className="font-bold text-gray-800">{title}</h3>
        <button onClick={copy}
          className="text-xs bg-gray-100 hover:bg-gray-200 px-3 py-1 rounded-full transition-colors">
          {copied ? '✓ Copied' : 'Copy'}
        </button>
      </div>
      <p className="text-gray-600 text-sm whitespace-pre-wrap leading-relaxed">{script}</p>
    </div>
  )
}

function DealOutcomeSection({ leadId }: { leadId: string }) {
  const [outcome, setOutcome]         = useState<string | null>(null)
  const [finalPrice, setFinalPrice]   = useState('')
  const [submitted, setSubmitted]     = useState(false)
  const [submitting, setSubmitting]   = useState(false)

  const doSubmit = async (o: string, price: number | null) => {
    setSubmitting(true)
    try {
      await fetch(`${API_URL}/api/metrics/outcome`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ leadId, outcome: o, finalPrice: price }),
      })
    } catch {
      // Non-critical — swallow errors silently
    } finally {
      setSubmitted(true)
      setSubmitting(false)
    }
  }

  const handleOutcome = async (o: string) => {
    setOutcome(o)
    if (o !== 'closed') await doSubmit(o, null)
  }

  if (submitted) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-2xl p-5 text-center">
        <p className="text-green-700 font-medium text-sm">
          Thanks for sharing — your feedback helps us improve the scripts.
        </p>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <h2 className="text-sm font-bold text-gray-600 mb-4">How did the deal go?</h2>
      {!outcome ? (
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => handleOutcome('closed')}
            className="px-4 py-2.5 bg-green-500 hover:bg-green-400 text-white text-sm font-medium rounded-lg transition-colors"
          >
            I closed the deal 🎉
          </button>
          <button
            onClick={() => handleOutcome('ongoing')}
            className="px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-sm font-medium rounded-lg transition-colors"
          >
            Still negotiating
          </button>
          <button
            onClick={() => handleOutcome('walked')}
            className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 text-sm font-medium rounded-lg transition-colors"
          >
            I walked away
          </button>
        </div>
      ) : outcome === 'closed' ? (
        <div className="flex flex-wrap gap-3 items-center">
          <input
            type="number"
            placeholder="Final out-the-door price (optional)"
            value={finalPrice}
            onChange={e => setFinalPrice(e.target.value)}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 w-60"
          />
          <button
            onClick={() => doSubmit('closed', finalPrice ? parseFloat(finalPrice) : null)}
            disabled={submitting}
            className="px-4 py-2 bg-green-500 hover:bg-green-400 disabled:bg-green-300 text-white text-sm font-medium rounded-lg transition-colors"
          >
            {submitting ? 'Saving…' : 'Submit'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

function DealerOutreachSection({
  pkg,
  make,
  model,
  trim,
  year,
  condition,
  zipCode,
}: {
  pkg: DealPackage
  make: string
  model?: string
  trim?: string
  year?: string
  condition?: string
  zipCode: string
}) {
  const [dealers, setDealers] = useState<Dealer[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [editingEmail, setEditingEmail] = useState<Record<string, string>>({})
  const [copied, setCopied] = useState<Record<string, boolean>>({})

  const findDealers = async () => {
    setLoading(true)
    setSearched(false)
    try {
      const qs = new URLSearchParams({ make: make.trim(), zipCode: zipCode.trim() })
      if (model?.trim())     qs.set('model', model.trim())
      if (trim?.trim())      qs.set('trim', trim.trim())
      if (year?.trim())      qs.set('year', year.trim())
      if (condition?.trim()) qs.set('condition', condition.trim())
      const res = await fetch(`${API_URL}/api/dealers?${qs.toString()}`)
      const data = await res.json()
      setDealers(Array.isArray(data) ? data : [])
    } catch {
      setDealers([])
    } finally {
      setLoading(false)
      setSearched(true)
    }
  }

  const getEmail = (dealer: Dealer) =>
    editingEmail[dealer.dealerId] !== undefined ? editingEmail[dealer.dealerId] : (dealer.email ?? '')

  const copyEmail = (dealerId: string, email: string) => {
    navigator.clipboard.writeText(email)
    setCopied(prev => ({ ...prev, [dealerId]: true }))
    setTimeout(() => setCopied(prev => ({ ...prev, [dealerId]: false })), 2000)
  }

  const mailtoLink = (email: string) => {
    const subject = encodeURIComponent(`Out-the-door price request — ${pkg.carSummary}`)
    const body = encodeURIComponent(pkg.scriptInitialOutreach)
    return `mailto:${email}?subject=${subject}&body=${body}`
  }

  const emailBadge = (source: Dealer['emailSource']) => {
    if (source === 'marketcheck')
      return <span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded">verified</span>
    return <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">no email</span>
  }

  const dealersWithEmail = dealers.filter(d => getEmail(d).includes('@'))

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold">Your Dealer Contact List</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Find nearby {make} dealerships — then email them directly using Script 1 below.
          </p>
        </div>
        {!searched && (
          <button
            onClick={findDealers}
            disabled={loading}
            className="bg-blue-600 hover:bg-blue-500 disabled:bg-blue-300 text-white font-bold px-5 py-2.5 rounded-lg text-sm transition-colors shrink-0"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Searching…
              </span>
            ) : (
              `Find ${make} Dealers Near ${zipCode}`
            )}
          </button>
        )}
      </div>

      {searched && dealers.length === 0 && (
        <div className="text-center py-8 text-gray-400">
          <p className="mb-3">No dealers found near that zip code. Try widening the radius or checking the make spelling.</p>
          <button onClick={findDealers} className="text-sm text-green-600 underline">
            Try again
          </button>
        </div>
      )}

      {dealers.length > 0 && (
        <>
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-gray-500">
              {dealers.length} dealers found — {dealersWithEmail.length} with email addresses
            </p>
            {searched && (
              <button onClick={findDealers} className="text-xs text-gray-400 underline">
                Refresh
              </button>
            )}
          </div>

          <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-3 mb-4 text-xs text-blue-700">
            Copy Script 1 from below, then use the <strong>Open in Email</strong> button to launch your email
            client with everything pre-filled. You send it — dealers treat it as a real buyer inquiry.
          </div>

          <div className="space-y-2 mb-2 max-h-96 overflow-y-auto pr-1">
            {dealers.map(dealer => {
              const rawEmail = getEmail(dealer)
              const email = rawEmail.trim()
              const hasEmail = email.includes('@')
              return (
                <div
                  key={dealer.dealerId}
                  className="flex items-start gap-3 p-3 rounded-xl border border-gray-100 bg-gray-50"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-gray-800">{dealer.name}</span>
                      {emailBadge(dealer.emailSource)}
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">{dealer.address}</p>

                    {/* Email row */}
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      <input
                        type="email"
                        placeholder="internet@dealership.com"
                        value={rawEmail}
                        onChange={e =>
                          setEditingEmail(prev => ({ ...prev, [dealer.dealerId]: e.target.value }))
                        }
                        className="text-xs border border-gray-200 rounded px-2 py-1 w-52 focus:outline-none focus:ring-1 focus:ring-green-400 bg-white"
                      />
                      {hasEmail && (
                        <>
                          <button
                            onClick={() => copyEmail(dealer.dealerId, email)}
                            className="text-xs bg-gray-100 hover:bg-gray-200 px-2 py-1 rounded transition-colors shrink-0"
                          >
                            {copied[dealer.dealerId] ? '✓ Copied' : 'Copy email'}
                          </button>
                          <a
                            href={mailtoLink(email)}
                            className="text-xs bg-blue-600 hover:bg-blue-500 text-white font-semibold px-3 py-1 rounded transition-colors shrink-0"
                          >
                            Open in Email →
                          </a>
                        </>
                      )}
                      {dealer.website && (
                        <a
                          href={dealer.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-blue-500 underline shrink-0"
                        >
                          website
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <p className="text-xs text-gray-400 mt-3">
            Tip: Send to 10–15 dealers at once. Competition between them is your best leverage.
          </p>
        </>
      )}
    </div>
  )
}

function IncentivesCard({ ctx }: { ctx: DealContext }) {
  const hasAny = ctx.nationalIncentives.length > 0 || ctx.regionalDeals.length > 0 ||
    ctx.stackableIncentives.length > 0 || ctx.marketBenchmark

  if (!hasAny) return null

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <div className="flex items-center gap-2 mb-4">
        <h2 className="text-lg font-bold">Current Incentives Found</h2>
        <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
          Live Research
        </span>
      </div>

      {ctx.researchSummary && (
        <p className="text-sm text-gray-600 mb-4 leading-relaxed">{ctx.researchSummary}</p>
      )}

      <div className="space-y-4">
        {ctx.nationalIncentives.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2">
              National (Manufacturer)
            </p>
            <ul className="space-y-1">
              {ctx.nationalIncentives.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="text-green-500 mt-0.5 shrink-0">●</span> {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {ctx.regionalDeals.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-2">
              Regional / Local Dealers
            </p>
            <ul className="space-y-1">
              {ctx.regionalDeals.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="text-blue-500 mt-0.5 shrink-0">●</span> {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {ctx.marketBenchmark && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-3">
            <p className="text-xs font-semibold text-yellow-700 uppercase tracking-wide mb-1">
              Market Benchmark (what buyers in your area are achieving)
            </p>
            <p className="text-sm text-gray-700">{ctx.marketBenchmark}</p>
          </div>
        )}

        {ctx.stackableIncentives.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-purple-700 uppercase tracking-wide mb-2">
              Stackable Bonuses (may combine with other offers)
            </p>
            <div className="flex flex-wrap gap-2">
              {ctx.stackableIncentives.map((item, i) => (
                <span key={i} className="text-xs bg-purple-100 text-purple-800 px-2 py-1 rounded-full">
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function FinanceTargetsCard({ pkg }: { pkg: DealPackage }) {
  if (pkg.purchaseType !== 'finance' || !pkg.targetApr) return null
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-blue-100 p-6">
      <h2 className="text-lg font-bold mb-4 text-blue-700">Finance Targets</h2>
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="bg-blue-50 rounded-xl p-4 text-center">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Target APR</p>
          <p className="text-2xl font-bold text-blue-600">{fmtApr(pkg.targetApr)}</p>
        </div>
        <div className="bg-orange-50 rounded-xl p-4 text-center">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Walk Away Above</p>
          <p className="text-2xl font-bold text-orange-500">
            {pkg.maxAcceptableApr ? fmtApr(pkg.maxAcceptableApr) : '—'}
          </p>
        </div>
      </div>
      {pkg.aprRationale && (
        <p className="text-sm text-gray-600 leading-relaxed">{pkg.aprRationale}</p>
      )}
      <div className="mt-3 bg-blue-50 rounded-lg px-4 py-2 text-xs text-blue-700">
        Negotiate the selling price first — don't mention how you're paying until the price is locked.
      </div>
    </div>
  )
}

function LeaseTargetsCard({ pkg }: { pkg: DealPackage }) {
  if (pkg.purchaseType !== 'lease') return null
  const mfApr = pkg.maxMoneyFactor ? (pkg.maxMoneyFactor * 2400).toFixed(1) : null
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-purple-100 p-6">
      <h2 className="text-lg font-bold mb-4 text-purple-700">Lease Targets</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
        {pkg.targetCapCost && (
          <div className="bg-purple-50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Target Cap Cost</p>
            <p className="text-xl font-bold text-purple-600">{fmt(pkg.targetCapCost)}</p>
            <p className="text-xs text-gray-400 mt-1">selling price to negotiate</p>
          </div>
        )}
        {pkg.targetMonthlyPayment && (
          <div className="bg-green-50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Target Monthly</p>
            <p className="text-xl font-bold text-green-600">{fmt(pkg.targetMonthlyPayment)}/mo</p>
            <p className="text-xs text-gray-400 mt-1">at target cap cost</p>
          </div>
        )}
        {pkg.maxMoneyFactor !== undefined && pkg.maxMoneyFactor > 0 && (
          <div className="bg-gray-50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Max Money Factor</p>
            <p className="text-xl font-bold text-gray-700">{pkg.maxMoneyFactor.toFixed(5)}</p>
            <p className="text-xs text-gray-400 mt-1">{mfApr ? `≈ ${mfApr}% APR equivalent` : ''}</p>
          </div>
        )}
        {pkg.residualPercent !== undefined && pkg.residualPercent > 0 && (
          <div className="bg-gray-50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Residual</p>
            <p className="text-xl font-bold text-gray-700">{pkg.residualPercent.toFixed(0)}%</p>
            <p className="text-xs text-gray-400 mt-1">of MSRP — not negotiable</p>
          </div>
        )}
        {pkg.acquisitionFee !== undefined && pkg.acquisitionFee > 0 && (
          <div className="bg-gray-50 rounded-xl p-4 text-center">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Acq. Fee</p>
            <p className="text-xl font-bold text-gray-700">{fmt(pkg.acquisitionFee)}</p>
            <p className="text-xs text-gray-400 mt-1">bank fee — not negotiable</p>
          </div>
        )}
      </div>
      <div className="bg-purple-50 rounded-lg px-4 py-2 text-xs text-purple-700">
        Never negotiate the monthly payment on the floor. Get the cap cost (selling price) locked in first — the payment follows from the math.
      </div>
    </div>
  )
}

export default function ResultPage() {
  const router = useRouter()
  const [pkg, setPkg] = useState<DealPackage | null>(null)
  const [leadMeta, setLeadMeta] = useState<{
    make: string
    model?: string
    trim?: string
    year?: string
    condition?: string
    zipCode: string
  } | null>(null)

  useEffect(() => {
    const stored = sessionStorage.getItem('dealPackage')
    if (!stored) { router.push('/intake'); return }
    setPkg(JSON.parse(stored))
    const meta = sessionStorage.getItem('leadMeta')
    if (meta) setLeadMeta(JSON.parse(meta))
  }, [router])

  if (!pkg) return (
    <div className="min-h-screen flex items-center justify-center text-gray-400">
      Loading your deal package…
    </div>
  )

  const isLease = pkg.purchaseType === 'lease'
  const isFinance = pkg.purchaseType === 'finance'
  const savings = pkg.msrp - pkg.targetPrice

  const purchaseLabel = isLease ? 'Lease' : isFinance ? 'Finance' : 'Cash'
  const purchaseColor = isLease ? 'bg-purple-100 text-purple-700' : isFinance ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'

  return (
    <div className="page-bg">
      <Header solid />
      <main>
      <div className="wrap page-section" style={{ maxWidth: 860 }}>
      <div className="space-y-8">

        {/* Header */}
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 mb-3">
            <div className="inline-block bg-green-100 text-green-700 font-bold px-4 py-1 rounded-full text-sm">
              Deal Package Ready
            </div>
            <div className={`inline-block font-bold px-4 py-1 rounded-full text-sm ${purchaseColor}`}>
              {purchaseLabel}
            </div>
          </div>
          <h1 className="text-3xl font-bold mb-1">{pkg.carSummary}</h1>
          <p className="text-gray-500 text-sm">Lead ID: {pkg.leadId}</p>
        </div>

        {/* Current Incentives */}
        {pkg.dealContext && <IncentivesCard ctx={pkg.dealContext} />}

        {/* Pricing Analysis */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-lg font-bold mb-5">
            {isLease ? 'Cap Cost Analysis' : 'Pricing Analysis'}
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[
              { label: 'MSRP / Sticker', value: pkg.msrp, color: 'text-gray-700' },
              { label: 'Fair Market', value: pkg.fairMarketPrice, color: 'text-blue-600' },
              { label: isLease ? 'Target Cap Cost' : 'Your Target Price', value: pkg.targetPrice, color: 'text-green-600' },
              { label: isLease ? 'Max Cap Cost' : 'Walk Away At', value: pkg.walkAwayPrice, color: 'text-orange-500' },
            ].map(item => (
              <div key={item.label} className="text-center bg-gray-50 rounded-xl p-4">
                <p className="text-xs text-gray-400 mb-1 font-medium uppercase tracking-wide">{item.label}</p>
                <p className={`text-xl font-bold ${item.color}`}>{fmt(item.value)}</p>
              </div>
            ))}
          </div>
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
            <p className="text-green-800 font-semibold text-sm">
              Potential savings vs MSRP: <span className="text-lg">{fmt(savings)}</span>
            </p>
          </div>
          <p className="text-gray-600 text-sm leading-relaxed">{pkg.pricingRationale}</p>
        </div>

        {/* Finance or Lease targets */}
        <FinanceTargetsCard pkg={pkg} />
        <LeaseTargetsCard pkg={pkg} />

        {/* Strategy */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-lg font-bold mb-3">Negotiation Strategy</h2>
          <p className="text-gray-600 text-sm leading-relaxed">{pkg.negotiationStrategy}</p>
        </div>

        {/* Dealer Outreach */}
        {leadMeta && (
          <DealerOutreachSection
            pkg={pkg}
            make={leadMeta.make}
            model={leadMeta.model}
            trim={leadMeta.trim}
            year={leadMeta.year}
            condition={leadMeta.condition}
            zipCode={leadMeta.zipCode}
          />
        )}

        {/* Scripts */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-lg font-bold mb-2">Your Email Scripts</h2>
          <p className="text-gray-400 text-sm mb-5">
            Copy each script and send it from your own email. Use Script 1 first, then follow the sequence as dealers respond.
          </p>
          <div className="space-y-4">
            <ScriptCard
              title="Script 1 — Initial Outreach (send to 10–20 dealers)"
              script={pkg.scriptInitialOutreach}
              color="border-blue-400"
            />
            <ScriptCard
              title="Script 2 — Pushback (when they dodge the price)"
              script={pkg.scriptPushback}
              color="border-yellow-400"
            />
            <ScriptCard
              title="Script 3 — Leverage Offer (pit dealers against each other)"
              script={pkg.scriptLeverageOffer}
              color="border-orange-400"
            />
            <ScriptCard
              title="Script 4 — Final Close (lock them in before showing up)"
              script={pkg.scriptFinalClose}
              color="border-green-400"
            />
            {pkg.scriptFinanceOffice && (
              <ScriptCard
                title={`Script 5 — ${isLease ? 'Finance Office (cap cost + money factor)' : 'Finance Office (APR + add-ons)'}`}
                script={pkg.scriptFinanceOffice}
                color="border-purple-400"
              />
            )}
          </div>
        </div>

        {/* Red Flags + Pro Tips */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-lg font-bold mb-4 text-red-600">Red Flags to Watch</h2>
            <ul className="space-y-2">
              {pkg.redFlags.map((flag, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                  <span className="text-red-400 mt-0.5 shrink-0">•</span> {flag}
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-lg font-bold mb-4 text-green-600">Pro Tips</h2>
            <ul className="space-y-2">
              {pkg.proTips.map((tip, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                  <span className="text-green-400 mt-0.5 shrink-0">•</span> {tip}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Deal Outcome */}
        <DealOutcomeSection leadId={pkg.leadId} />

        {/* Footer */}
        <div className="text-center space-y-3 pb-8">
          <p className="text-gray-500 text-sm">
            Questions?{' '}
            <a href="mailto:support@outthedoordeals.com" className="text-green-600 underline">
              Contact us
            </a>.
          </p>
          <Link href="/intake" className="inline-block text-sm text-gray-400 hover:text-gray-600 underline">
            Submit another deal
          </Link>
        </div>

      </div>
      </div>
      </main>
      <Footer />
    </div>
  )
}
