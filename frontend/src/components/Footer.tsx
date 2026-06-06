import Link from 'next/link'

export default function Footer() {
  return (
    <footer>
      <div className="wrap foot">
        <Link href="/" className="brand"><span className="mark" /> OutTheDoorDeals</Link>
        <span className="s">© 2026 · Not affiliated with any dealership · support@outthedoordeals.com</span>
      </div>
    </footer>
  )
}
