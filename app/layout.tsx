import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'TradeAI — Smart Crypto Terminal',
  description: 'AI-powered technical analysis for crypto markets',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="bg-bg0 text-text0 font-sans overflow-hidden h-screen">
        {children}
      </body>
    </html>
  )
}
