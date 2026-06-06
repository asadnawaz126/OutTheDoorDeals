'use client'

import Link from 'next/link'

export type ModalCar = {
  year:  string | number
  make:  string
  model: string
  trim?: string | null
  vin?:  string | null
  listingSource?: string | null
}

/**
 * "Build my emails" prompt. Stripe checkout isn't wired yet, so we present the
 * $50 confirmation with an "internal demo" note and route the operator through
 * to /intake with the car pre-filled.
 */
export default function PricingModal({
  open, onClose, car,
}: {
  open:    boolean
  onClose: () => void
  car:     ModalCar | null
}) {
  if (!open || !car) return null

  const intakeQs = new URLSearchParams()
  intakeQs.set('make',  car.make)
  intakeQs.set('model', car.model)
  intakeQs.set('year',  String(car.year))
  if (car.trim)          intakeQs.set('trim',          car.trim)
  if (car.vin)           intakeQs.set('vin',           car.vin)
  if (car.listingSource) intakeQs.set('listingSource', car.listingSource)
  const intakeUrl = `/intake?${intakeQs.toString()}`

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal-card" onClick={e => e.stopPropagation()}>
        <div style={{ padding: '28px 30px', borderBottom: '1px solid var(--line)' }}>
          <div className="eyebrow">Build my emails — $50</div>
          <h3 style={{ fontSize: 22, fontWeight: 800, marginTop: 8, letterSpacing: '-.02em' }}>
            {car.year} {car.make} {car.model}{car.trim ? ` ${car.trim}` : ''}
          </h3>
          <p style={{ color: 'var(--ink-2)', fontSize: 14.5, marginTop: 6 }}>
            We&apos;ll research current pricing and incentives near you, then write the five emails you need —
            ready to send from your own inbox.
          </p>
        </div>
        <div style={{ padding: '20px 30px 0' }}>
          <div style={{
            background: 'var(--blue-soft)', color: 'var(--blue-deep)',
            border: '1px solid #c8d8ff', borderRadius: 12, padding: '12px 14px',
            fontSize: 13.5, fontWeight: 600,
          }}>
            Internal demo — Stripe checkout isn&apos;t wired yet. Continue to test the flow without paying.
          </div>
        </div>
        <div style={{ padding: '20px 30px 28px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Link href={intakeUrl} className="btn btn-blue wide" style={{ justifyContent: 'center' }}>
            Continue to deal form →
          </Link>
          <button type="button" onClick={onClose} className="btn btn-line wide" style={{ justifyContent: 'center' }}>
            Back
          </button>
        </div>
      </div>
    </div>
  )
}
