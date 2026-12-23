'use client'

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
} from 'lucide-react'
import type { UserSummary } from '@/lib/types'

interface AppShellProps {
  user: UserSummary | null
  children: React.ReactNode
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname()
  const router = useRouter()

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  const navItems = [
    { href: '/', label: 'Live Queue', icon: CarFront },
    { href: '/checkin', label: 'QR Check-In', icon: QrCode },
    { href: '/logs', label: 'Daily Logs', icon: History },
    { href: '/students', label: 'Students (50)', icon: Users },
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
                      {user.role === 'ADMIN' ? 'Admin · Full Access' : `${user.rollNo} · Viewer`}
                    </span>
                  </div>
                  {user.role === 'ADMIN' && (
                    <ShieldCheck size={16} color="#059669" aria-label="Admin" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-outline btn-sm"
                  title="Sign out"
                >
                  <LogOut size={15} />
                  <span style={{ display: 'inline' }}>Sign Out</span>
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
    </div>
  )
}
