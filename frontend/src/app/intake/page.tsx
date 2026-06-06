'use client'

import { Suspense } from 'react'
import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { trimStrings } from '@/lib/trim'
import Header from '@/components/Header'
import Footer from '@/components/Footer'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

type FormData = {
  make: string
  model: string
  trim: string
  year: string
  condition: string
  purchaseType: 'cash' | 'finance' | 'lease'
  creditScoreTier: string
  loanTermMonths: string
  leaseTermMonths: string
  preferredMileage: string
  budget: string
  maxMonthlyPayment: string
  zipCode: string
  hasTradeIn: boolean
  tradeInDetails: string
  timeline: string
  customerName: string
  customerEmail: string
  customerPhone: string
  vin: string
  listingSource: string
}

const initial: FormData = {
  make: '', model: '', trim: '', year: '',
  condition: 'new',
  purchaseType: 'cash',
  creditScoreTier: 'good',
  loanTermMonths: '60',
  leaseTermMonths: '36',
  preferredMileage: '12000',
  budget: '', maxMonthlyPayment: '',
  zipCode: '', hasTradeIn: false, tradeInDetails: '',
  timeline: 'this_week', customerName: '', customerEmail: '', customerPhone: '',
  vin: '', listingSource: '',
}

const purchaseTypes = [
  {
    value: 'cash',
    label: 'Pay Cash',
    icon: '💵',
    desc: 'Best OTD price — no financing',
  },
  {
    value: 'finance',
    label: 'Finance',
    icon: '🏦',
    desc: 'Lock best price + lowest APR',
  },
  {
    value: 'lease',
    label: 'Lease',
    icon: '🔑',
    desc: 'Negotiate cap cost, not payment',
  },
] as const

export default function IntakePage() {
  return (
    <Suspense fallback={<div className="page-bg" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div style={{ width: 24, height: 24, border: '2px solid var(--blue)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'pbin .6s linear infinite' }} /></div>}>
      <IntakeForm />
    </Suspense>
  )
}

function IntakeForm() {
  const router = useRouter()
  const params = useSearchParams()
  const [form, setForm] = useState<FormData>({
    ...initial,
    make:          params.get('make')          || '',
    model:         params.get('model')         || '',
    trim:          params.get('trim')          || '',
    year:          params.get('year')          || '',
    condition:     params.get('condition')     || 'new',
    vin:           params.get('vin')           || '',
    listingSource: params.get('listingSource') || '',
  })
  const [loading, setLoading] = useState(false)
  const [loadingStep, setLoadingStep] = useState('')
  const [error, setError] = useState('')

  const set = (field: keyof FormData, value: string | boolean) =>
    setForm((f) => ({ ...f, [field]: value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setLoadingStep('Researching current deals in your area…')

    try {
      const f = trimStrings(form)
      const payload = {
        ...f,
        year: parseInt(f.year),
        budget: parseFloat(f.budget),
        maxMonthlyPayment: f.maxMonthlyPayment ? parseFloat(f.maxMonthlyPayment) : null,
        loanTermMonths: f.purchaseType === 'finance' ? parseInt(f.loanTermMonths) : null,
        leaseTermMonths: f.purchaseType === 'lease' ? parseInt(f.leaseTermMonths) : null,
        preferredMileage: f.purchaseType === 'lease' ? parseInt(f.preferredMileage) : null,
        creditScoreTier: f.purchaseType === 'finance' ? f.creditScoreTier : null,
      }

      // Simulate phase label switch after a moment
      setTimeout(() => setLoadingStep('Building your negotiation package…'), 6000)

      const res = await fetch(`${API_URL}/api/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Something went wrong')
      }

      const dealPackage = await res.json()
      sessionStorage.setItem('dealPackage', JSON.stringify(dealPackage))
      sessionStorage.setItem('leadMeta', JSON.stringify({
        make:      f.make,
        model:     f.model,
        trim:      f.trim,
        year:      f.year,
        condition: f.condition,
        zipCode:   f.zipCode,
      }))
      router.push('/result')

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit. Please try again.')
    } finally {
      setLoading(false)
      setLoadingStep('')
    }
  }

  const inputClass = 'w-full border border-gray-200 bg-white rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-gray-900'
  const labelClass = 'block text-sm font-semibold text-slate-700 mb-1'

  return (
    <div className="page-bg">
      <Header solid />
      <main>
        <div className="wrap page-section" style={{ maxWidth: 760 }}>

        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <span className="eyebrow">Tell us about your deal</span>
          <h1 className="page-title" style={{ marginTop: 8 }}>Tell us about your deal</h1>
          <p className="page-sub">
            We&apos;ll research current deals in your area, then generate your full negotiation package.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6" style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 22, padding: 32, boxShadow: '0 18px 44px -36px rgba(10,24,56,.4)' }}>

          {/* Car Details */}
          <div>
            <h2 className="text-lg font-bold mb-4 pb-2 border-b border-gray-100">The Car</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Make *</label>
                <input className={inputClass} placeholder="Toyota" value={form.make}
                  onChange={e => set('make', e.target.value)} required />
              </div>
              <div>
                <label className={labelClass}>Model *</label>
                <input className={inputClass} placeholder="Camry" value={form.model}
                  onChange={e => set('model', e.target.value)} required />
              </div>
              <div>
                <label className={labelClass}>Trim *</label>
                <input className={inputClass} placeholder="XSE V6" value={form.trim}
                  onChange={e => set('trim', e.target.value)} required />
              </div>
              <div>
                <label className={labelClass}>Year *</label>
                <input className={inputClass} placeholder="2024" type="number"
                  min="2000" max="2026" value={form.year}
                  onChange={e => set('year', e.target.value)} required />
              </div>
            </div>
            <div className="mt-4">
              <label className={labelClass}>Condition *</label>
              <select className={inputClass} value={form.condition}
                onChange={e => set('condition', e.target.value)}>
                <option value="new">New</option>
                <option value="used">Used / Pre-owned</option>
                <option value="cpo">Certified Pre-Owned (CPO)</option>
              </select>
            </div>
          </div>

          {/* How are you buying? */}
          <div>
            <h2 className="text-lg font-bold mb-4 pb-2 border-b border-gray-100">How Are You Buying?</h2>
            <div className="grid grid-cols-3 gap-3">
              {purchaseTypes.map(({ value, label, icon, desc }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => set('purchaseType', value)}
                  className={`rounded-xl border-2 p-4 text-left transition-all ${
                    form.purchaseType === value
                      ? 'border-green-500 bg-green-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="text-2xl mb-1">{icon}</div>
                  <div className="font-bold text-sm text-gray-800">{label}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{desc}</div>
                </button>
              ))}
            </div>

            {/* Finance sub-fields */}
            {form.purchaseType === 'finance' && (
              <div className="mt-4 grid grid-cols-2 gap-4 p-4 bg-blue-50 rounded-xl border border-blue-100">
                <div>
                  <label className={labelClass}>Credit Score</label>
                  <select className={inputClass} value={form.creditScoreTier}
                    onChange={e => set('creditScoreTier', e.target.value)}>
                    <option value="excellent">Excellent (750+)</option>
                    <option value="good">Good (700–749)</option>
                    <option value="fair">Fair (650–699)</option>
                    <option value="rebuilding">Rebuilding (&lt;650)</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Loan Term</label>
                  <select className={inputClass} value={form.loanTermMonths}
                    onChange={e => set('loanTermMonths', e.target.value)}>
                    <option value="36">36 months</option>
                    <option value="48">48 months</option>
                    <option value="60">60 months</option>
                    <option value="72">72 months</option>
                    <option value="84">84 months</option>
                  </select>
                </div>
              </div>
            )}

            {/* Lease sub-fields */}
            {form.purchaseType === 'lease' && (
              <div className="mt-4 grid grid-cols-2 gap-4 p-4 bg-purple-50 rounded-xl border border-purple-100">
                <div>
                  <label className={labelClass}>Lease Term</label>
                  <select className={inputClass} value={form.leaseTermMonths}
                    onChange={e => set('leaseTermMonths', e.target.value)}>
                    <option value="24">24 months</option>
                    <option value="36">36 months</option>
                    <option value="39">39 months</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Miles / Year</label>
                  <select className={inputClass} value={form.preferredMileage}
                    onChange={e => set('preferredMileage', e.target.value)}>
                    <option value="10000">10,000 mi/yr</option>
                    <option value="12000">12,000 mi/yr</option>
                    <option value="15000">15,000 mi/yr</option>
                  </select>
                </div>
                <div className="col-span-2 text-xs text-purple-700 bg-purple-100 rounded-lg px-3 py-2">
                  Tip: We'll help you negotiate the <strong>cap cost (selling price)</strong>, not the monthly payment — that's where the real money is.
                </div>
              </div>
            )}
          </div>

          {/* Budget */}
          <div>
            <h2 className="text-lg font-bold mb-4 pb-2 border-b border-gray-100">Budget</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>
                  {form.purchaseType === 'lease' ? 'Max Monthly Budget ($)' : 'Max Total Budget ($)'} *
                </label>
                <input className={inputClass}
                  placeholder={form.purchaseType === 'lease' ? '400' : '38000'}
                  type="number" value={form.budget}
                  onChange={e => set('budget', e.target.value)} required />
              </div>
              {form.purchaseType !== 'cash' && (
                <div>
                  <label className={labelClass}>
                    {form.purchaseType === 'lease' ? 'Ideal Monthly Payment ($)' : 'Max Monthly Payment ($)'}
                  </label>
                  <input className={inputClass}
                    placeholder={form.purchaseType === 'lease' ? '350 (optional)' : '600 (optional)'}
                    type="number" value={form.maxMonthlyPayment}
                    onChange={e => set('maxMonthlyPayment', e.target.value)} />
                </div>
              )}
            </div>
          </div>

          {/* Location & Timeline */}
          <div>
            <h2 className="text-lg font-bold mb-4 pb-2 border-b border-gray-100">Location & Timeline</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Zip Code *</label>
                <input className={inputClass} placeholder="75034" value={form.zipCode}
                  onChange={e => set('zipCode', e.target.value)} required />
              </div>
              <div>
                <label className={labelClass}>When do you want to buy? *</label>
                <select className={inputClass} value={form.timeline}
                  onChange={e => set('timeline', e.target.value)}>
                  <option value="asap">ASAP — ready now</option>
                  <option value="this_week">This week</option>
                  <option value="this_month">This month</option>
                  <option value="just_browsing">Just exploring</option>
                </select>
              </div>
            </div>
          </div>

          {/* Trade-in */}
          <div>
            <h2 className="text-lg font-bold mb-4 pb-2 border-b border-gray-100">Trade-In</h2>
            <label className="flex items-center gap-3 cursor-pointer mb-3">
              <input type="checkbox" className="w-5 h-5 accent-green-500"
                checked={form.hasTradeIn}
                onChange={e => set('hasTradeIn', e.target.checked)} />
              <span className="font-medium">I have a trade-in</span>
            </label>
            {form.hasTradeIn && (
              <div>
                <label className={labelClass}>Trade-In Details</label>
                <input className={inputClass} placeholder="e.g. 2019 Honda Civic EX, ~60k miles"
                  value={form.tradeInDetails}
                  onChange={e => set('tradeInDetails', e.target.value)} />
              </div>
            )}
          </div>

          {/* Contact */}
          <div>
            <h2 className="text-lg font-bold mb-4 pb-2 border-b border-gray-100">Your Info</h2>
            <div className="space-y-4">
              <div>
                <label className={labelClass}>Name *</label>
                <input className={inputClass} placeholder="John Smith" value={form.customerName}
                  onChange={e => set('customerName', e.target.value)} required />
              </div>
              <div>
                <label className={labelClass}>Email *</label>
                <input className={inputClass} type="email" placeholder="john@gmail.com"
                  value={form.customerEmail}
                  onChange={e => set('customerEmail', e.target.value)} required />
              </div>
              <div>
                <label className={labelClass}>Phone (optional)</label>
                <input className={inputClass} type="tel" placeholder="(555) 000-0000"
                  value={form.customerPhone}
                  onChange={e => set('customerPhone', e.target.value)} />
              </div>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn btn-blue wide">
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                {loadingStep || 'Working…'}
              </span>
            ) : (
              'Get my negotiation package →'
            )}
          </button>

          <p className="text-center text-xs text-gray-400">
            We'll never share your info with dealers without your permission.
          </p>
        </form>
      </div>
      </main>
      <Footer />
    </div>
  )
}
