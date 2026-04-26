'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

type User = { id: string; email: string; full_name: string; role: string; wallet_address: string; last_login: string; created_at: string }

export default function AdminPanel() {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [currentUser, setCurrentUser] = useState<{role:string}|null>(null)
  const router = useRouter()

  // Create user form state
  const [showCreate, setShowCreate] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newName, setNewName] = useState('')
  const [newRole, setNewRole] = useState('viewer')
  const [newWallet, setNewWallet] = useState('')
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState('')

  useEffect(() => {
    fetch('/api/auth/me').then(r => {
      if (r.status === 401) { router.push('/login'); return }
      r.json().then(d => {
        if (!d.user || d.user.role !== 'admin') { router.push('/'); return }
        setCurrentUser(d.user)
        loadUsers()
      })
    }).catch(() => router.push('/login'))
  }, [])

  async function loadUsers() {
    setLoading(true)
    const res = await fetch('/api/admin/users')
    if (res.ok) { const d = await res.json(); setUsers(d.users || []) }
    else setError('Failed to load users')
    setLoading(false)
  }

  async function updateRole(id: string, role: string) {
    await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, role }),
    })
    loadUsers()
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault()
    setCreateLoading(true)
    setCreateError('')
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newEmail, password: newPassword, full_name: newName, role: newRole, wallet_address: newWallet || null }),
      })
      const data = await res.json()
      if (!res.ok) { setCreateError(data.error || 'Failed to create user'); setCreateLoading(false); return }
      setNewEmail(''); setNewPassword(''); setNewName(''); setNewRole('viewer'); setNewWallet('')
      setShowCreate(false)
      loadUsers()
    } catch {
      setCreateError('Network error')
    }
    setCreateLoading(false)
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    localStorage.removeItem('auth_user')
    router.push('/welcome')
  }

  const roleColor = (r: string) => r === 'admin' ? 'text-red-400 bg-red-400/10' : r === 'analyst' ? 'text-yellow-400 bg-yellow-400/10' : 'text-green-400 bg-green-400/10'

  return (
    <div className="min-h-screen bg-gradient-to-br from-black via-gray-900 to-black p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-white">Admin Panel</h1>
            <p className="text-gray-400 text-sm mt-1">User Management & Role-Based Access Control</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setShowCreate(!showCreate)} className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white transition text-sm font-semibold">
              + Create User
            </button>
            <button onClick={logout} className="px-4 py-2 rounded-lg border border-gray-700 text-gray-300 hover:text-white hover:border-gray-500 transition text-sm">
              Sign Out
            </button>
          </div>
        </div>

        {/* Create User Form */}
        {showCreate && (
          <div className="rounded-xl border border-red-900/30 bg-gray-950 p-6 mb-6">
            <h2 className="text-white font-semibold mb-4">Create New User</h2>
            <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Email *</label>
                <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} required
                  className="w-full px-3 py-2 rounded-lg bg-gray-900 border border-gray-700 text-white text-sm focus:outline-none focus:border-red-500" placeholder="user@example.com" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Password *</label>
                <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={6}
                  className="w-full px-3 py-2 rounded-lg bg-gray-900 border border-gray-700 text-white text-sm focus:outline-none focus:border-red-500" placeholder="Min 6 characters" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Full Name</label>
                <input type="text" value={newName} onChange={e => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-900 border border-gray-700 text-white text-sm focus:outline-none focus:border-red-500" placeholder="John Doe" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Role</label>
                <select value={newRole} onChange={e => setNewRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-900 border border-gray-700 text-white text-sm focus:outline-none focus:border-red-500">
                  <option value="viewer">Viewer</option>
                  <option value="analyst">Analyst</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm text-gray-400 mb-1">Wallet Address (optional)</label>
                <input type="text" value={newWallet} onChange={e => setNewWallet(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-900 border border-gray-700 text-white text-sm focus:outline-none focus:border-red-500" placeholder="0x..." />
              </div>
              {createError && <p className="md:col-span-2 text-red-400 text-sm">{createError}</p>}
              <div className="md:col-span-2 flex gap-3">
                <button type="submit" disabled={createLoading}
                  className="px-6 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition disabled:opacity-50">
                  {createLoading ? 'Creating...' : 'Create User'}
                </button>
                <button type="button" onClick={() => setShowCreate(false)}
                  className="px-6 py-2 rounded-lg border border-gray-700 text-gray-400 hover:text-white text-sm transition">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          {[
            { label: 'Total Users', value: users.length, color: 'blue' },
            { label: 'Admins', value: users.filter(u=>u.role==='admin').length, color: 'red' },
            { label: 'Analysts', value: users.filter(u=>u.role==='analyst').length, color: 'yellow' },
          ].map(s => (
            <div key={s.label} className="rounded-xl border border-gray-800 bg-gray-950 p-5">
              <p className="text-gray-400 text-sm">{s.label}</p>
              <p className="text-3xl font-bold text-white mt-1">{s.value}</p>
            </div>
          ))}
        </div>

        {/* RBAC Legend */}
        <div className="rounded-xl border border-gray-800 bg-gray-950 p-5 mb-6">
          <h2 className="text-white font-semibold mb-3">Role Permissions (RBAC)</h2>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div className="rounded-lg border border-red-500/20 p-3">
              <span className="text-red-400 font-bold">Admin</span>
              <ul className="text-gray-400 mt-2 space-y-1"><li>✓ All access</li><li>✓ Manage users</li><li>✓ Change roles</li><li>✓ View all data</li></ul>
            </div>
            <div className="rounded-lg border border-yellow-500/20 p-3">
              <span className="text-yellow-400 font-bold">Analyst</span>
              <ul className="text-gray-400 mt-2 space-y-1"><li>✓ View DEX data</li><li>✓ View flows</li><li>✓ View hotspots</li><li>✗ Manage users</li></ul>
            </div>
            <div className="rounded-lg border border-green-500/20 p-3">
              <span className="text-green-400 font-bold">Viewer</span>
              <ul className="text-gray-400 mt-2 space-y-1"><li>✓ View dashboard</li><li>✓ View blocks/txns</li><li>✗ DEX analytics</li><li>✗ Admin access</li></ul>
            </div>
          </div>
        </div>

        {/* Users Table */}
        <div className="rounded-xl border border-gray-800 bg-gray-950 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-800"><h2 className="text-white font-semibold">Users</h2></div>
          {loading ? <div className="p-8 text-center text-gray-400">Loading...</div> : error ? <div className="p-8 text-center text-red-400">{error}</div> : (
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-gray-400">
                <th className="text-left px-5 py-3">User</th>
                <th className="text-left px-5 py-3">Wallet</th>
                <th className="text-left px-5 py-3">Role</th>
                <th className="text-left px-5 py-3">Last Login</th>
                <th className="text-left px-5 py-3">Actions</th>
              </tr></thead>
              <tbody>{users.map(u => (
                <tr key={u.id} className="border-b border-gray-800/50 hover:bg-gray-900/30 transition">
                  <td className="px-5 py-3"><div className="text-white">{u.full_name || 'No name'}</div><div className="text-gray-500">{u.email}</div></td>
                  <td className="px-5 py-3 text-gray-400 font-mono text-xs">{u.wallet_address ? u.wallet_address.slice(0,10)+'...' : '—'}</td>
                  <td className="px-5 py-3"><span className={`px-2 py-1 rounded-md text-xs font-semibold ${roleColor(u.role)}`}>{u.role}</span></td>
                  <td className="px-5 py-3 text-gray-400">{u.last_login ? new Date(u.last_login).toLocaleDateString() : 'Never'}</td>
                  <td className="px-5 py-3">
                    <select value={u.role} onChange={e => updateRole(u.id, e.target.value)}
                      className="bg-gray-900 border border-gray-700 text-white text-xs rounded px-2 py-1">
                      <option value="viewer">Viewer</option>
                      <option value="analyst">Analyst</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
