'use client'

import { useState } from 'react'
import Link from 'next/link'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

type SearchForm = {
  make: string
  model: string
  year: string
  zipCode: string
}

type SearchResult = {
  dealerCount: number
  estimatedVehicleCount: number
  make: string
  model: string
  year: string
  zipCode: string
}

function PricingModal({
  open,
  onClose,
  searchResult,
}: {
  open: boolean
  onClose: () => void
  searchResult: SearchResult | null
}) {
  if (!open) return null

  const intakeUrl = searchResult
    ? `/intake?make=${encodeURIComponent(searchResult.make)}&model=${encodeURIComponent(searchResult.model)}&year=${encodeURIComponent(searchResult.year)}`
    : '/intake'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 relative"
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
          ].map((item) => (
            <li key={item} className="flex items-start gap-3 text-sm text-gray-700">
              <span className="text-green-500 mt-0.5 shrink-0 font-bold">✓</span>
              {item}
            </li>
          ))}
        </ul>

        {searchResult && (
          <p className="text-xs text-center text-gray-400 mb-4">
            For your {searchResult.year} {searchResult.make} {searchResult.model} near {searchResult.zipCode}
          </p>
        )}

        <Link
          href={intakeUrl}
          className="block w-full bg-green-500 hover:bg-green-400 text-white font-bold py-4 rounded-xl text-center text-lg transition-colors"
        >
          Get My Negotiation Package →
        </Link>

        <p className="text-xs text-center text-gray-400 mt-3">
          You'll fill in your full deal details on the next page.
        </p>
      </div>
    </div>
  )
}

export default function Home() {
  const [searchForm, setSearchForm] = useState<SearchForm>({
    make: '',
    model: '',
    year: new Date().getFullYear().toString(),
    zipCode: '',
  })
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [showModal, setShowModal] = useState(false)

  const setField = (field: keyof SearchForm, value: string) =>
    setSearchForm(f => ({ ...f, [field]: value }))

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    setSearching(true)
    setSearchError('')
    setSearchResult(null)

    try {
      const params = new URLSearchParams({
        make: searchForm.make,
        model: searchForm.model,
        year: searchForm.year,
        zipCode: searchForm.zipCode,
      })
      const res = await fetch(`${API_URL}/api/search/preview?${params}`)
      if (!res.ok) throw new Error('Search failed')
      const data: SearchResult = await res.json()
      if (data.dealerCount === 0) {
        setSearchError('No dealerships found near that zip code. Try a nearby zip or check the make spelling.')
        return
      }
      setSearchResult(data)
    } catch {
      setSearchError('Search unavailable right now. Try again or proceed directly to the deal form.')
    } finally {
      setSearching(false)
    }
  }

  const inputClass =
    'w-full border border-gray-200 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-green-500 text-gray-800 text-sm bg-white'

  return (
    <main className="min-h-screen bg-white">
      <PricingModal
        open={showModal}
        onClose={() => setShowModal(false)}
        searchResult={searchResult}
      />

      {/* Hero */}
      <section className="bg-gray-900 text-white overflow-hidden">
        <div className="max-w-6xl mx-auto px-6 py-20 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <span className="inline-block bg-green-500/20 text-green-400 text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-widest mb-6">
              No haggling. No dealership visits.
            </span>
            <h1 className="text-5xl font-bold leading-tight mb-5">
              We Write It.<br />
              You Send It.<br />
              <span className="text-green-400">You Win.</span>
            </h1>
            <p className="text-gray-300 text-lg mb-3 leading-relaxed">
              We research current deals in your area and write your personalized negotiation scripts — you send them from your own inbox and keep every dollar saved.
            </p>
            <p className="text-gray-500 text-sm mb-8">
              Dealers respond to real buyers. Be your own advocate.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href="#search"
                className="bg-green-500 hover:bg-green-400 text-white font-bold py-3.5 px-8 rounded-xl text-base transition-colors"
              >
                Find My Deal →
              </a>
              <a
                href="#how-it-works"
                className="text-gray-300 hover:text-white font-medium py-3.5 px-6 rounded-xl border border-gray-700 hover:border-gray-500 text-base transition-colors"
              >
                How it works
              </a>
            </div>
          </div>

          <div className="hidden md:block">
            <img
              src="https://images.unsplash.com/photo-1767907571229-01cf4ba03590?ixlib=rb-4.0.0&w=1200&q=80"
              alt="Luxury cars in showroom"
              className="rounded-2xl shadow-2xl object-cover w-full h-80"
            />
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="bg-green-500 text-white py-5">
        <div className="max-w-4xl mx-auto px-6 flex flex-wrap justify-center gap-8 text-center">
          {[
            { stat: '$50', label: 'flat fee per vehicle' },
            { stat: '5+', label: 'ready-to-send email scripts' },
            { stat: '10–20', label: 'dealers contacted in your area' },
            { stat: '$0', label: 'commissions or hidden fees' },
          ].map(({ stat, label }) => (
            <div key={label}>
              <p className="text-2xl font-bold">{stat}</p>
              <p className="text-green-100 text-sm">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Search */}
      <section id="search" className="py-20 px-6 bg-gray-50">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold mb-3">See What's Near You</h2>
            <p className="text-gray-500 max-w-md mx-auto">
              Enter the car you're after and your zip code — we'll show you how many dealerships
              are in your area before you commit to anything.
            </p>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
            <form onSubmit={handleSearch}>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wide">
                    Make
                  </label>
                  <input
                    className={inputClass}
                    placeholder="Toyota"
                    value={searchForm.make}
                    onChange={e => setField('make', e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wide">
                    Model
                  </label>
                  <input
                    className={inputClass}
                    placeholder="Camry"
                    value={searchForm.model}
                    onChange={e => setField('model', e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wide">
                    Year
                  </label>
                  <input
                    className={inputClass}
                    type="number"
                    min="2000"
                    max={new Date().getFullYear() + 1}
                    placeholder="2025"
                    value={searchForm.year}
                    onChange={e => setField('year', e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wide">
                    Zip Code
                  </label>
                  <input
                    className={inputClass}
                    placeholder="75034"
                    value={searchForm.zipCode}
                    onChange={e => setField('zipCode', e.target.value)}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={searching}
                className="w-full bg-gray-900 hover:bg-gray-800 disabled:bg-gray-400 text-white font-bold py-3.5 rounded-xl transition-colors"
              >
                {searching ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Searching dealerships…
                  </span>
                ) : (
                  'Check Availability →'
                )}
              </button>
            </form>

            {/* Result */}
            {searchResult && (
              <div className="mt-6 p-5 bg-green-50 border border-green-200 rounded-xl text-center">
                <p className="text-green-800 text-base font-bold mb-1">
                  We found at least {searchResult.estimatedVehicleCount} {searchResult.make}{' '}
                  {searchResult.model}s across {searchResult.dealerCount} dealership
                  {searchResult.dealerCount !== 1 ? 's' : ''} near {searchResult.zipCode}.
                </p>
                <p className="text-green-700 text-sm mb-5">
                  Ready to get your personalized negotiation emails for $50?
                </p>
                <button
                  onClick={() => setShowModal(true)}
                  className="bg-green-500 hover:bg-green-400 text-white font-bold py-3 px-8 rounded-xl transition-colors"
                >
                  Get Started — $50 →
                </button>
              </div>
            )}

            {searchError && (
              <div className="mt-5 text-sm text-center space-y-2">
                <p className="text-red-600">{searchError}</p>
                <Link href="/intake" className="text-green-600 underline text-xs">
                  Skip ahead to the deal form →
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-3">How It Works</h2>
          <p className="text-gray-500 text-center mb-14 max-w-lg mx-auto">
            Three steps between you and a better deal — no dealership visits required to get started.
          </p>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                step: '1',
                title: 'Tell Us About Your Deal',
                desc: 'Fill out a quick form — car, purchase type, budget, zip. Takes about 2 minutes.',
                accent: 'bg-blue-50 text-blue-600',
              },
              {
                step: '2',
                title: 'We Research & Write Your Emails',
                desc: 'We pull current manufacturer incentives and regional benchmarks, then generate negotiation scripts tailored to your exact situation.',
                accent: 'bg-green-50 text-green-600',
              },
              {
                step: '3',
                title: 'You Send. You Save.',
                desc: 'Copy the emails, send them to nearby dealers from your own inbox, and follow the playbook as they respond.',
                accent: 'bg-purple-50 text-purple-600',
              },
            ].map(item => (
              <div key={item.step} className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100 text-center">
                <div className={`w-12 h-12 ${item.accent} rounded-full flex items-center justify-center font-bold text-xl mx-auto mb-5`}>
                  {item.step}
                </div>
                <h3 className="text-lg font-bold mb-3">{item.title}</h3>
                <p className="text-gray-500 text-sm leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-14 rounded-2xl overflow-hidden shadow-sm">
            <img
              src="https://images.pexels.com/photos/29566906/pexels-photo-29566906.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=1"
              alt="Rows of new cars at a dealership lot"
              className="w-full h-52 object-cover"
            />
          </div>
        </div>
      </section>

      {/* Why sending yourself wins */}
      <section className="py-20 px-6 bg-gray-50">
        <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-14 items-center">
          <div>
            <img
              src="https://plus.unsplash.com/premium_photo-1661292112163-2710d94d6c5f?ixlib=rb-4.0.0&w=800&q=80"
              alt="Customer receiving car keys at dealership"
              className="rounded-2xl shadow-sm w-full object-cover h-80"
            />
          </div>
          <div>
            <h2 className="text-3xl font-bold mb-6">Why Sending It Yourself Wins</h2>
            <div className="space-y-6">
              {[
                {
                  title: 'Dealers see a real buyer',
                  desc: "When the email comes from your inbox, it's a live lead. Dealers take that seriously in a way they don't with third-party services.",
                },
                {
                  title: 'You control the timeline',
                  desc: 'You decide when to follow up, when to push, and when to walk. Our scripts hand you the exact words for every moment.',
                },
                {
                  title: 'No middleman markup',
                  desc: 'Every dollar saved goes directly to you. We charge $50 flat — not a cut of your savings.',
                },
              ].map(({ title, desc }) => (
                <div key={title} className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center shrink-0 mt-0.5">
                    <span className="text-green-600 text-sm font-bold">✓</span>
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 mb-1">{title}</h3>
                    <p className="text-gray-500 text-sm leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="py-20 px-6">
        <div className="max-w-lg mx-auto text-center">
          <h2 className="text-3xl font-bold mb-3">Simple, Honest Pricing</h2>
          <p className="text-gray-500 mb-10">One price. One car. No surprises.</p>

          <div className="bg-gray-900 text-white rounded-2xl p-10 text-left">
            <div className="flex items-end gap-2 mb-1">
              <p className="text-6xl font-bold">$50</p>
              <p className="text-gray-400 mb-2">per vehicle</p>
            </div>
            <p className="text-gray-500 text-sm mb-8">One-time. No subscription. No commission on savings.</p>

            <ul className="space-y-3 mb-10">
              {[
                'Current deal research — incentives, regional benchmarks, market rate',
                'Personalized initial outreach email',
                'Pushback, leverage, and closing emails',
                'Counteroffer email when dealers reply',
                'Nearby dealer list with verified contact info',
                'Valid for one vehicle until deal is closed or you move on',
              ].map(item => (
                <li key={item} className="flex items-start gap-3 text-sm text-gray-300">
                  <span className="text-green-400 mt-0.5 shrink-0">✓</span>
                  {item}
                </li>
              ))}
            </ul>

            <button
              onClick={() => setShowModal(true)}
              className="w-full bg-green-500 hover:bg-green-400 text-white font-bold py-4 rounded-xl text-lg transition-colors"
            >
              Get Started →
            </button>
          </div>
        </div>
      </section>

      {/* CTA banner */}
      <section className="bg-green-500 py-16 px-6 text-center text-white">
        <h2 className="text-3xl font-bold mb-3">Ready to Stop Leaving Money on the Table?</h2>
        <p className="text-green-100 mb-8 max-w-xl mx-auto">
          Most buyers overpay by $2,000–$5,000. For $50, you'll know exactly what to write and when.
        </p>
        <button
          onClick={() => setShowModal(true)}
          className="bg-white text-green-600 hover:bg-green-50 font-bold py-4 px-10 rounded-xl text-lg transition-colors"
        >
          Get My Negotiation Package →
        </button>
      </section>

      {/* Footer */}
      <footer className="text-center py-10 text-gray-400 text-sm border-t border-gray-100">
        <p>© {new Date().getFullYear()} OutTheDoorDeals. Not affiliated with any dealership.</p>
        <p className="mt-1">
          Questions?{' '}
          <a href="mailto:support@outthedoordeals.com" className="text-green-600 hover:underline">
            support@outthedoordeals.com
          </a>
        </p>
      </footer>
    </main>
  )
}
