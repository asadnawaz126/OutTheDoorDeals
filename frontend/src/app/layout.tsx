import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'OutTheDoorDeals — We Negotiate Your Car Deal',
  description: 'Save $1,000+ on your next car. We handle the entire negotiation for you.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900 antialiased">
        {children}
      </body>
    </html>
  )
}
