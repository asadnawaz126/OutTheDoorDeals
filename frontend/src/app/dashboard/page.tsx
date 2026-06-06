'use client'

import { useState } from 'react'
import Header from '@/components/Header'
import Footer from '@/components/Footer'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

/**
 * Operator dashboard — for YOUR use (not customer-facing).
 * Lets you:
 * - Paste in a saved deal package (from Google Sheets or sessionStorage)
 * - Send outreach emails to dealers
 * - Generate counteroffers from dealer replies
 */
export default function DashboardPage() {
  // ─── Outreach ────────────────────────────────────────────────────────────
  const [leadId, setLeadId] = useState('')
  const [dealerEmails, setDealerEmails] = useState('')
  const [emailSubject, setEmailSubject] = useState('Ready to buy this week – best OTD price?')
  const [emailBody, setEmailBody] = useState('')
  const [scriptStage, setScriptStage] = useState('INITIAL')
  const [outreachResult, setOutreachResult] = useState<{ sent: number; failed: number; failedEmails: string[] } | null>(null)
  const [outreachLoading, setOutreachLoading] = useState(false)

  // ─── Counteroffer ─────────────────────────────────────────────────────────
  const [carSummary, setCarSummary] = useState('')
  const [currentOffer, setCurrentOffer] = useState('')
  const [dealerReply, setDealerReply] = useState('')
  const [counterOffer, setCounterOffer] = useState('')
  const [counterLoading, setCounterLoading] = useState(false)

  const [error, setError] = useState('')

  const sendOutreach = async () => {
    setOutreachLoading(true)
    setError('')
    try {
      const emails = dealerEmails.split('\n').map(e => e.trim()).filter(Boolean)
      const res = await fetch(`${API_URL}/api/negotiation/outreach`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId: leadId.trim(),
          dealerEmails: emails,
          subject: emailSubject.trim(),
          emailBody: emailBody.trim(),
          scriptStage,
        }),
      })
      if (!res.ok) throw new Error('Outreach request failed')
      const data = await res.json()
      setOutreachResult(data)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to send outreach')
    } finally {
      setOutreachLoading(false)
    }
  }

  const generateCounterOffer = async () => {
    setCounterLoading(true)
    setError('')
    try {
      const res = await fetch(`${API_URL}/api/negotiation/counteroffer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dealerReply: dealerReply.trim(),
          currentOffer: currentOffer.trim(),
          carSummary: carSummary.trim(),
        }),
      })
      if (!res.ok) throw new Error('Counteroffer request failed')
      const data = await res.json()
      setCounterOffer(data.counterOffer)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to generate counteroffer')
    } finally {
      setCounterLoading(false)
    }
  }

  const inputClass = "w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
  const labelClass = "block text-sm font-semibold text-gray-700 mb-1"
  const sectionClass = "bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4"

  return (
    <div className="page-bg">
      <Header solid />
      <main>
      <div className="wrap page-section" style={{ maxWidth: 860 }}>
      <div className="space-y-8">

        <div>
          <span className="eyebrow">Internal</span>
          <h1 className="page-title" style={{ marginTop: 8 }}>Operator dashboard</h1>
          <p className="page-sub">Internal tool — not customer-facing.</p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
            {error}
          </div>
        )}

        {/* Dealer Outreach */}
        <div className={sectionClass}>
          <h2 className="text-lg font-bold border-b border-gray-100 pb-3">Send Dealer Outreach</h2>

          <div>
            <label className={labelClass}>Lead ID</label>
            <input className={inputClass} placeholder="From Google Sheets or result page"
              value={leadId} onChange={e => setLeadId(e.target.value)} />
          </div>

          <div>
            <label className={labelClass}>Script Stage</label>
            <select className={inputClass} value={scriptStage} onChange={e => setScriptStage(e.target.value)}>
              <option value="INITIAL">1 — Initial Outreach</option>
              <option value="PUSHBACK">2 — Pushback</option>
              <option value="LEVERAGE">3 — Leverage Offer</option>
              <option value="CLOSE">4 — Final Close</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>Email Subject</label>
            <input className={inputClass} value={emailSubject}
              onChange={e => setEmailSubject(e.target.value)} />
          </div>

          <div>
            <label className={labelClass}>Email Body (paste the script from the result page)</label>
            <textarea className={inputClass} rows={6} value={emailBody}
              onChange={e => setEmailBody(e.target.value)}
              placeholder="Paste the negotiation script here..." />
          </div>

          <div>
            <label className={labelClass}>Dealer Emails (one per line)</label>
            <textarea className={inputClass} rows={5} value={dealerEmails}
              onChange={e => setDealerEmails(e.target.value)}
              placeholder={`sales@dealerA.com\nsales@dealerB.com\ninternetmanager@dealerC.com`} />
          </div>

          <button
            onClick={sendOutreach}
            disabled={outreachLoading || !emailBody || !dealerEmails || !leadId}
            className="btn btn-blue wide"
          >
            {outreachLoading ? 'Sending...' : 'Send Outreach Emails'}
          </button>

          {outreachResult && (
            <div className={`rounded-lg px-4 py-3 text-sm ${outreachResult.failed === 0 ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-yellow-50 text-yellow-700 border border-yellow-200'}`}>
              ✓ Sent {outreachResult.sent} emails.
              {outreachResult.failed > 0 && (
                <span> Failed: {outreachResult.failedEmails.join(', ')}</span>
              )}
            </div>
          )}
        </div>

        {/* Counteroffer Generator */}
        <div className={sectionClass}>
          <h2 className="text-lg font-bold border-b border-gray-100 pb-3">Generate Counteroffer</h2>
          <p className="text-gray-500 text-sm">Paste a dealer's reply and get the next move from Claude.</p>

          <div>
            <label className={labelClass}>Car Summary</label>
            <input className={inputClass} placeholder="2024 Toyota Camry XSE V6 (New)"
              value={carSummary} onChange={e => setCarSummary(e.target.value)} />
          </div>

          <div>
            <label className={labelClass}>Current Best Offer ($)</label>
            <input className={inputClass} type="number" placeholder="36500"
              value={currentOffer} onChange={e => setCurrentOffer(e.target.value)} />
          </div>

          <div>
            <label className={labelClass}>Dealer's Reply (paste their email)</label>
            <textarea className={inputClass} rows={5} value={dealerReply}
              onChange={e => setDealerReply(e.target.value)}
              placeholder="Paste the dealer's email response here..." />
          </div>

          <button
            onClick={generateCounterOffer}
            disabled={counterLoading || !dealerReply || !currentOffer || !carSummary}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-blue-300 text-white font-bold py-3 rounded-lg transition-colors"
          >
            {counterLoading ? 'Generating...' : 'Generate Counteroffer with Claude'}
          </button>

          {counterOffer && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <div className="flex justify-between items-center mb-2">
                <p className="text-sm font-semibold text-gray-700">Suggested Response:</p>
                <button
                  onClick={() => navigator.clipboard.writeText(counterOffer)}
                  className="text-xs bg-gray-200 hover:bg-gray-300 px-3 py-1 rounded-full"
                >
                  Copy
                </button>
              </div>
              <p className="text-sm text-gray-600 whitespace-pre-wrap leading-relaxed">{counterOffer}</p>
            </div>
          )}
        </div>

      </div>
      </div>
      </main>
      <Footer />
    </div>
  )
}
