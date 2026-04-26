'use client'
import Link from 'next/link'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useState, useEffect } from 'react'
import { isValidAddress, isValidTxHash } from '@/lib/utils'

type AuthUser = { email?: string; role: string; name?: string } | null

export default function Navbar() {
  const [searchQuery, setSearchQuery] = useState('')
  const [user, setUser] = useState<AuthUser>(null)
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const loginHref = (() => {
    const redirect = searchParams.get('redirect') || (pathname !== '/welcome' && pathname !== '/login' ? pathname : null)
    return redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login'
  })()

  useEffect(() => {
    const stored = localStorage.getItem('auth_user')
    setUser(stored ? JSON.parse(stored) : null)

    // Validate session against server on mount and route changes
    fetch('/api/auth/me').then(r => {
      if (r.status === 401) {
        localStorage.removeItem('auth_user')
        setUser(null)
      } else {
        r.json().then(d => {
          if (d.user) {
            localStorage.setItem('auth_user', JSON.stringify(d.user))
            setUser(d.user)
          }
        }).catch(() => {})
      }
    }).catch(() => {})
  }, [pathname])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!searchQuery.trim()) return
    if (isValidTxHash(searchQuery)) router.push(`/search?tx=${searchQuery}`)
    else if (isValidAddress(searchQuery)) router.push(`/search?address=${searchQuery}`)
    else if (!isNaN(Number(searchQuery))) router.push(`/search?block=${searchQuery}`)
    else router.push(`/search?q=${searchQuery}`)
    setSearchQuery('')
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    localStorage.removeItem('auth_user')
    setUser(null); router.push('/welcome')
  }

  const roleColor = (r: string) => r === 'admin' ? 'bg-red-500/20 text-red-300 border-red-500/30' : r === 'analyst' ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30' : 'bg-green-500/20 text-green-300 border-green-500/30'

  return (
    <nav className="bg-black border-b border-red-900/30 sticky top-0 z-50 backdrop-blur-md bg-opacity-90">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center space-x-2">
            <div className="w-10 h-10 bg-gradient-to-br from-red-500 to-red-700 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-xl">V</span>
            </div>
            <span className="text-white font-bold text-xl">VeChain Scanner</span>
          </Link>

          {user && (
            <div className="hidden md:flex items-center space-x-6">
              <Link href="/" className="text-gray-300 hover:text-red-400 transition-colors text-sm">Network</Link>
              <Link href="/status" className="text-gray-300 hover:text-red-400 transition-colors text-sm">Status</Link>
              {['analyst', 'admin'].includes(user.role) && (
                <>
                  <Link href="/flows" className="text-gray-300 hover:text-red-400 transition-colors text-sm">Flows</Link>
                  <Link href="/hotspots" className="text-gray-300 hover:text-red-400 transition-colors text-sm">Hotspots</Link>
                  <Link href="/dex" className="text-gray-300 hover:text-red-400 transition-colors text-sm">DEX</Link>
                </>
              )}
              {user.role === 'admin' && <Link href="/admin" className="text-red-400 hover:text-red-300 transition-colors text-sm font-semibold">Admin</Link>}
            </div>
          )}

          <div className="flex items-center space-x-3">
            {user && (
              <form onSubmit={handleSearch} className="hidden md:flex items-center">
                <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search tx / address / block…"
                  className="w-48 px-3 py-1.5 text-sm bg-gray-900 border border-gray-700 rounded-l-lg text-white placeholder-gray-500 focus:outline-none focus:border-red-500"
                />
                <button type="submit" className="px-3 py-1.5 bg-red-600 hover:bg-red-700 rounded-r-lg text-white text-sm">🔍</button>
              </form>
            )}
            {user ? (
              <div className="flex items-center space-x-2">
                <span className={`px-2 py-0.5 text-xs rounded border ${roleColor(user.role)}`}>{user.role}</span>
                <span className="text-gray-400 text-xs hidden lg:block">{user.email || user.name}</span>
                <button onClick={handleLogout} className="text-xs text-gray-400 hover:text-white border border-red-900/50 px-2 py-1 rounded transition">Log Out</button>
              </div>
            ) : (
              <Link href={loginHref} className="text-sm px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition">Sign In</Link>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
