'use client'
import Link from 'next/link'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'

function WelcomePageInner() {
  const [stats, setStats] = useState({ blocks: '—' })
  const searchParams = useSearchParams()
  const redirect = searchParams.get('redirect')
  const loginHref = redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login'

  useEffect(() => {
    fetch('https://mainnet.vechain.org/blocks/best')
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(d => setStats({ blocks: Number(d.number).toLocaleString() }))
      .catch(() => setStats({ blocks: '24M+' }))
  }, [])

  return (
    <div className="min-h-screen bg-black text-white overflow-hidden">

      {/* Ambient glow */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[600px] bg-red-600/8 rounded-full blur-3xl pointer-events-none" />

      {/* Hero */}
      <section className="relative flex flex-col items-center justify-center pt-28 pb-20 px-4">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-14 h-14 bg-gradient-to-br from-red-500 to-red-700 rounded-xl flex items-center justify-center shadow-lg shadow-red-500/20">
            <span className="text-white font-bold text-2xl">V</span>
          </div>
          <span className="text-2xl font-bold tracking-tight">TeamGray</span>
        </div>

        <h1 className="text-5xl md:text-6xl font-bold text-center max-w-3xl leading-tight mb-6">
          See what&apos;s really happening on{' '}
          <span className="bg-gradient-to-r from-red-400 to-red-600 bg-clip-text text-transparent">VeChain</span>
        </h1>

        <p className="text-lg text-gray-400 text-center max-w-xl mb-10 leading-relaxed">
          Real-time network monitoring, DEX trade tracking, and on-chain flow analysis — all in one dashboard.
          Stop guessing. Start seeing.
        </p>

        <div className="flex items-center gap-4 mb-16">
          <Link href={loginHref} className="px-8 py-3.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-lg text-lg transition shadow-lg shadow-red-600/25 hover:shadow-red-500/40">
            Get Access
          </Link>
          <a href="#features" className="px-6 py-3.5 border border-gray-700 hover:border-gray-500 text-gray-300 hover:text-white rounded-lg transition text-lg">
            See Features
          </a>
        </div>

        {/* Live Stats Bar */}
        <div className="flex items-center gap-8 md:gap-14 px-8 py-4 rounded-2xl border border-gray-800/60 bg-gray-950/80 backdrop-blur-sm">
          <div className="text-center">
            <div className="flex items-center gap-1.5 mb-1">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-xs text-green-400 font-medium uppercase tracking-wider">Live</span>
            </div>
            <p className="text-2xl font-bold text-white">{stats.blocks}</p>
            <p className="text-xs text-gray-500">Latest Block</p>
          </div>
          <div className="w-px h-12 bg-gray-800" />
          <div className="text-center">
            <p className="text-2xl font-bold text-white">24/7</p>
            <p className="text-xs text-gray-500">Monitoring</p>
          </div>
          <div className="w-px h-12 bg-gray-800" />
          <div className="text-center">
            <p className="text-2xl font-bold text-white">Mainnet</p>
            <p className="text-xs text-gray-500">VeChain Network</p>
          </div>
        </div>
      </section>

      {/* Problem → Solution */}
      <section className="py-20 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-red-400 text-sm font-semibold uppercase tracking-widest mb-4">The Problem</p>
          <h2 className="text-3xl md:text-4xl font-bold mb-6">
            On-chain data is overwhelming.<br />
            <span className="text-gray-500">Most tools make it worse.</span>
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl mx-auto mb-12">
            Block explorers dump raw data. Spreadsheets can&apos;t keep up. You need a tool that turns
            blockchain noise into actionable intelligence — automatically, in real-time.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-gray-800 bg-gray-950 p-6 text-left">
              <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center mb-4">
                <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h3 className="text-white font-semibold mb-2">Instant, Not Stale</h3>
              <p className="text-gray-500 text-sm">Live block and transaction feeds. No refresh buttons, no delays. Data streams as it hits the chain.</p>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-950 p-6 text-left">
              <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center mb-4">
                <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <h3 className="text-white font-semibold mb-2">Patterns, Not Noise</h3>
              <p className="text-gray-500 text-sm">Spot whale movements, track DEX volume spikes, and identify wallet clusters with visual analytics.</p>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-950 p-6 text-left">
              <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center mb-4">
                <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h3 className="text-white font-semibold mb-2">Secure & Role-Based</h3>
              <p className="text-gray-500 text-sm">JWT authentication with tiered access. Viewers see the dashboard, analysts get full analytics, admins control it all.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 px-4 border-t border-gray-900">
        <div className="max-w-5xl mx-auto">
          <p className="text-red-400 text-sm font-semibold uppercase tracking-widest mb-4 text-center">Platform Features</p>
          <h2 className="text-3xl md:text-4xl font-bold text-center mb-16">Everything you need to monitor VeChain</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Feature 1 */}
            <div className="group rounded-2xl border border-gray-800 bg-gradient-to-b from-gray-950 to-black p-8 hover:border-red-900/40 transition-all">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-red-500/20 to-red-600/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                </div>
                <h3 className="text-white font-semibold text-lg">Network Dashboard</h3>
              </div>
              <p className="text-gray-400 text-sm leading-relaxed mb-4">
                Live block production, transaction throughput, and active wallet counts. See the heartbeat of VeChain at a glance with auto-updating metrics.
              </p>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 text-xs rounded bg-green-500/10 text-green-400 border border-green-500/20">Viewer</span>
              </div>
            </div>

            {/* Feature 2 */}
            <div className="group rounded-2xl border border-gray-800 bg-gradient-to-b from-gray-950 to-black p-8 hover:border-red-900/40 transition-all">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-yellow-500/20 to-yellow-600/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <h3 className="text-white font-semibold text-lg">DEX Analytics</h3>
              </div>
              <p className="text-gray-400 text-sm leading-relaxed mb-4">
                Track every swap across VeChain DEXs. Monitor trading pair volumes, price movements, and liquidity shifts before the crowd notices.
              </p>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 text-xs rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">Analyst</span>
              </div>
            </div>

            {/* Feature 3 */}
            <div className="group rounded-2xl border border-gray-800 bg-gradient-to-b from-gray-950 to-black p-8 hover:border-red-900/40 transition-all">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500/20 to-blue-600/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                  </svg>
                </div>
                <h3 className="text-white font-semibold text-lg">Flow Visualization</h3>
              </div>
              <p className="text-gray-400 text-sm leading-relaxed mb-4">
                Map token movements between wallets. Follow the money, identify connected addresses, and visualize transaction graphs in real-time.
              </p>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 text-xs rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">Analyst</span>
              </div>
            </div>

            {/* Feature 4 */}
            <div className="group rounded-2xl border border-gray-800 bg-gradient-to-b from-gray-950 to-black p-8 hover:border-red-900/40 transition-all">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-500/20 to-orange-600/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                  </svg>
                </div>
                <h3 className="text-white font-semibold text-lg">Hotspot Detection</h3>
              </div>
              <p className="text-gray-400 text-sm leading-relaxed mb-4">
                Automatically detect unusual activity clusters. Spot high-volume wallets, sudden transaction bursts, and emerging on-chain trends.
              </p>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 text-xs rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">Analyst</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-4 border-t border-gray-900">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">Ready to see the chain clearly?</h2>
          <p className="text-gray-400 text-lg mb-10">
            Join the analysts and teams already using TeamGray to stay ahead of on-chain activity.
          </p>
          <Link href={loginHref} className="inline-block px-10 py-4 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-lg text-lg transition shadow-lg shadow-red-600/25 hover:shadow-red-500/40">
            Sign In Now
          </Link>
          <p className="mt-6 text-gray-600 text-sm">
            Need an account? Contact your team admin.
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-900 py-8 px-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-gradient-to-br from-red-500 to-red-700 rounded flex items-center justify-center">
              <span className="text-white font-bold text-xs">V</span>
            </div>
            <span className="text-gray-500 text-sm">TeamGray</span>
          </div>
          <p className="text-gray-700 text-xs">VeChain Blockchain Analytics Platform</p>
        </div>
      </footer>
    </div>
  )
}

export default function WelcomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <WelcomePageInner />
    </Suspense>
  )
}
