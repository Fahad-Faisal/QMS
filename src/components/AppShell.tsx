'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  CarFront,
  QrCode,
  History,
  Users,
  LogIn,
  LogOut,
  ShieldCheck,
  KeyRound,
} from 'lucide-react'
import type { UserSummary } from '@/lib/types'
import { SiteWideTurnMonitor } from './SiteWideTurnMonitor'

interface AppShellProps {
  user: UserSummary | null
  children: React.ReactNode
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname()
  const router = useRouter()

  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwError, setPwError] = useState('')
  const [pwSuccess, setPwSuccess] = useState('')
  const [savingPw, setSavingPw] = useState(false)

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  function openPasswordModal() {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setPwError('')
    setPwSuccess('')
    setShowPasswordModal(true)
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault()
    setPwError('')
    setPwSuccess('')

    if (newPassword.length < 4) {
      setPwError('New password must be at least 4 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.')
      return
    }

    setSavingPw(true)
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = await res.json()
      if (!res.ok) {
        setPwError(data.error || 'Could not update password.')
      } else {
        setPwSuccess('Password updated successfully!')
        setCurrentPassword('')
        setNewPassword('')
        setConfirmPassword('')
        window.setTimeout(() => setShowPasswordModal(false), 1200)
      }
    } catch {
      setPwError('Network error while changing password.')
    } finally {
      setSavingPw(false)
    }
  }

  const navItems = [
    { href: '/', label: 'Live Queue', icon: CarFront },
    { href: '/checkin', label: 'QR Check-In', icon: QrCode },
    { href: '/logs', label: 'Daily Logs', icon: History },
    { href: '/students', label: 'Students', icon: Users },
  ]

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true">
              <CarFront size={20} />
            </span>
            <span>
              DriveQueue
              <span className="brand-sub">Driving Lesson FCFS</span>
            </span>
          </Link>

          <nav className="nav-links" aria-label="Primary">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = pathname === item.href
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-link ${active ? 'active' : ''}`}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="user-pill-wrap">
            {user ? (
              <>
                <div className="user-pill">
                  <img
                    src={
                      user.avatarUrl ||
                      `/api/avatar?roll=${encodeURIComponent(user.rollNo)}&name=${encodeURIComponent(user.name)}`
                    }
                    alt={user.name}
                  />
                  <div className="user-pill-meta">
                    <span className="user-pill-name">{user.name}</span>
                    <span className="user-pill-role">
                      {user.role === 'ADMIN'
                        ? 'Admin · Full Access'
                        : user.role === 'MODERATOR'
                        ? `Roll ${user.rollNo} · Moderator`
                        : `Roll ${user.rollNo} · Viewer`}
                    </span>
                  </div>
                  {(user.role === 'ADMIN' || user.role === 'MODERATOR') && (
                    <ShieldCheck
                      size={16}
                      color={user.role === 'ADMIN' ? '#059669' : '#2563eb'}
                      aria-label={user.role === 'ADMIN' ? 'Admin' : 'Moderator'}
                    />
                  )}
                </div>
                <button
                  type="button"
                  onClick={openPasswordModal}
                  className="btn btn-outline btn-sm"
                  title="Change password"
                  aria-label="Change password"
                >
                  <KeyRound size={15} />
                  <span className="hide-xs">Password</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-outline btn-sm"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={15} />
                  <span className="hide-xs">Sign Out</span>
                </button>
              </>
            ) : (
              <Link href="/login" className="btn btn-dark btn-sm">
                <LogIn size={15} />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <SiteWideTurnMonitor user={user} />

      <main className="main-container">{children}</main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`mobile-nav-item ${active ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Change Password Modal (User & Admin) */}
      {showPasswordModal && (
        <div className="modal-backdrop" onClick={() => setShowPasswordModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <KeyRound size={19} color="#1d4ed8" />
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800 }}>Change Password</h2>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
              Signed in as <strong>{user?.name}</strong> ({user?.phone}).
            </p>

            {pwError && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'var(--crimson-soft)',
                  border: '1px solid var(--crimson-border)',
                  color: '#991b1b',
                  fontSize: '0.82rem',
                  marginBottom: 12,
                }}
              >
                {pwError}
              </div>
            )}

            {pwSuccess && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'var(--emerald-soft)',
                  border: '1px solid var(--emerald-border)',
                  color: '#065f46',
                  fontSize: '0.82rem',
                  marginBottom: 12,
                }}
              >
                {pwSuccess}
              </div>
            )}

            <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div className="field">
                <label className="label">Current Password</label>
                <input
                  className="input"
                  type="password"
                  placeholder="Default is 123456"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="label">New Password</label>
                <input
                  className="input"
                  type="password"
                  placeholder="At least 4 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="label">Confirm New Password</label>
                <input
                  className="input"
                  type="password"
                  placeholder="Repeat new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowPasswordModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingPw}>
                  {savingPw ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
