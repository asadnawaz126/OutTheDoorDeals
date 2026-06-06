'use client'

import Link from 'next/link'

/**
 * Shared site header. Use <Header /> on the landing page (transparent over the navy hero),
 * <Header solid /> on every other page (white background, dark text).
 */
export default function Header({ solid = false }: { solid?: boolean }) {
  return (
    <header className={`nav${solid ? ' solid' : ''}`}>
      <div className="wrap nav-in">
        <Link href="/" className="brand"><span className="mark" /> OutTheDoorDeals</Link>
        <nav className="nav-links">
          <Link href="/#how">How it works</Link>
          <Link href="/#playbook">The playbook</Link>
          <Link href="/#cost">The math</Link>
          <Link href="/#price">Pricing</Link>
        </nav>
        <Link href="/#start" className="btn btn-cyan">Get started</Link>
      </div>
    </header>
  )
}
