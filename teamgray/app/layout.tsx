import './globals.css'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import Navbar from '@/components/Navbar'

export const metadata: Metadata = {
  title: 'VeChain Scanner - Blockchain Explorer',
  description: 'Modern blockchain scanner for VeChain network',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        <Suspense fallback={<div className="h-16 border-b border-red-900/30 bg-black" />}>
          <Navbar />
        </Suspense>
        <main className="min-h-screen bg-gradient-to-br from-black via-gray-900 to-black">
          {children}
        </main>
      </body>
    </html>
  )
}
