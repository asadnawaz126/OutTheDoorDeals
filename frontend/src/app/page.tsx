import Link from 'next/link'

export default function Home() {
  return (
    <main className="min-h-screen">

      {/* Hero */}
      <section className="bg-gray-900 text-white py-24 px-6 text-center">
        <h1 className="text-5xl font-bold mb-6 leading-tight">
          We Negotiate Your Car Deal.<br />
          <span className="text-green-400">You Save $1,000+.</span>
        </h1>
        <p className="text-xl text-gray-300 mb-4 max-w-2xl mx-auto">
          Tell us what you want. We contact dealers, pit them against each other,
          and hand you the best out-the-door price — or you don't pay.
        </p>
        <p className="text-gray-400 mb-10">No haggling. No dealership games. Just a better deal.</p>
        <Link
          href="/intake"
          className="bg-green-500 hover:bg-green-400 text-white font-bold py-4 px-10 rounded-lg text-lg transition-colors"
        >
          Get My Deal →
        </Link>
      </section>

      {/* How it works */}
      <section className="py-20 px-6 max-w-5xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-14">How It Works</h2>
        <div className="grid md:grid-cols-3 gap-10 text-center">
          {[
            {
              step: '1',
              title: 'Tell Us What You Want',
              desc: 'Fill out a quick form — car, budget, zip code. Takes 2 minutes.',
            },
            {
              step: '2',
              title: 'We Contact Dealers',
              desc: 'We reach out to 10–20 dealers in your area and negotiate on your behalf.',
            },
            {
              step: '3',
              title: 'You Get the Best Deal',
              desc: 'We hand you the winning offer, scripts, and exactly what to say when you show up.',
            },
          ].map((item) => (
            <div key={item.step} className="bg-white rounded-xl p-8 shadow-sm border border-gray-100">
              <div className="w-12 h-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center font-bold text-xl mx-auto mb-4">
                {item.step}
              </div>
              <h3 className="text-xl font-semibold mb-3">{item.title}</h3>
              <p className="text-gray-500">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section className="bg-white py-20 px-6">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-3xl font-bold mb-6">Simple Pricing</h2>
          <div className="bg-gray-900 text-white rounded-2xl p-10">
            <p className="text-5xl font-bold mb-2">$99</p>
            <p className="text-gray-400 mb-8">flat fee per deal — or 15% of savings, whichever is less</p>
            <ul className="text-left space-y-3 mb-10 text-gray-300">
              {[
                'Full pricing analysis (MSRP vs fair market vs target)',
                'All 4 negotiation email scripts',
                'Dealer outreach on your behalf',
                'Counteroffer support until deal is closed',
                '100% money back if we don\'t save you at least $500',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="text-green-400 mt-1">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/intake"
              className="bg-green-500 hover:bg-green-400 text-white font-bold py-4 px-10 rounded-lg text-lg transition-colors inline-block"
            >
              Start Now →
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="text-center py-10 text-gray-400 text-sm">
        <p>© {new Date().getFullYear()} OutTheDoorDeals. Not affiliated with any dealership.</p>
      </footer>

    </main>
  )
}
