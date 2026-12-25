'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { CarFront, KeyRound, LogIn, Phone, ShieldCheck, UserCheck } from 'lucide-react'

function LoginFormContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const errorParam = searchParams.get('error')
  const emailParam = searchParams.get('email')
  const nextRaw = searchParams.get('next') || '/'
  const nextPath = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/'

  const [googleEnabled, setGoogleEnabled] = useState(false)
  const [demoEnabled, setDemoEnabled] = useState(true)
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => {
        setGoogleEnabled(Boolean(d.googleOAuthEnabled))
        setDemoEnabled(Boolean(d.demoLoginEnabled))
      })
      .catch(() => {})
  }, [])

  const oauthError = useMemo(() => {
    if (!errorParam) return ''
    if (errorParam === 'google_not_configured') {
      return 'Google OAuth credentials are not configured in .env yet (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).'
    }
    if (errorParam === 'unregistered_email') {
      return `Google email "${emailParam || ''}" is not registered in the database yet. Ask the Admin to attach your Gmail in the student roster or migration.`
    }
    return 'Google sign-in could not be completed. Please try again.'
  }, [errorParam, emailParam])

  const displayedError = errorMsg || oauthError

  async function handleAccountLogin(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg('')
    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      })
      const rawText = await res.text()
      let data: { error?: string } = {}
      try {
        data = rawText ? JSON.parse(rawText) : {}
      } catch {
        data = {}
      }
      if (!res.ok) {
        setErrorMsg(data.error || `Sign-in failed (HTTP ${res.status})`)
      } else {
        router.push(nextPath)
        router.refresh()
      }
    } catch {
      setErrorMsg('Network error while signing in. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        background: 'var(--bg)',
      }}
    >
      <div className="card card-pad" style={{ width: '100%', maxWidth: 440 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <span className="brand-mark">
            <CarFront size={20} />
          </span>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Sign in to DriveQueue</h1>
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Sign in with your Mobile Number &amp; Password or Google OAuth
            </p>
          </div>
        </div>

        {displayedError && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 10,
              background: 'var(--crimson-soft)',
              border: '1px solid var(--crimson-border)',
              color: '#991b1b',
              fontSize: '0.84rem',
              marginBottom: 14,
            }}
          >
            {displayedError}
          </div>
        )}

        {/* Primary Phone No + Default Password Login for All Accounts */}
        <form onSubmit={handleAccountLogin} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          <div className="field">
            <label className="label">Phone Number (or Roll No / Email)</label>
            <div className="search-box">
              <Phone size={15} />
              <input
                className="input mono"
                placeholder="e.g. 01581903192 or 199"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="field">
            <label className="label">Password</label>
            <input
              className="input"
              type="password"
              placeholder="Default password: 123456"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-dark btn-lg" disabled={loading}>
            <KeyRound size={15} />
            <span>{loading ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>

        {demoEnabled && (
          <div
            style={{
              marginTop: 12,
              padding: 10,
              borderRadius: 10,
              background: 'var(--surface-muted)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
              Default password for all accounts: <span className="mono">123456</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setIdentifier('ADMIN-01')
                  setPassword('123456')
                }}
              >
                <ShieldCheck size={14} />
                <span>Fill Admin (ADMIN-01)</span>
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setIdentifier('01581903192')
                  setPassword('123456')
                }}
              >
                <UserCheck size={14} />
                <span>Fill Student (01581903192)</span>
              </button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0' }}>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', fontWeight: 700 }}>
            OR PASSWORDLESS
          </span>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        </div>

        {/* Google OAuth Button */}
        <a
          href="/api/auth/google"
          className="btn btn-outline btn-lg"
          style={{ width: '100%', marginBottom: 10, justifyContent: 'center' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>Continue with Google (No Password)</span>
        </a>
        {!googleEnabled && (
          <p style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', textAlign: 'center', marginBottom: 8 }}>
            Optional: Add <span className="mono">GOOGLE_CLIENT_ID</span> &amp; <span className="mono">GOOGLE_CLIENT_SECRET</span> in Vercel env to enable Google OAuth.
          </p>
        )}

        <div style={{ marginTop: 12, textAlign: 'center' }}>
          <Link href="/" className="btn btn-ghost btn-sm">
            <LogIn size={14} />
            <span>Continue as Guest Viewer (Read-Only)</span>
          </Link>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: 'center' }}>Loading sign-in...</div>}>
      <LoginFormContent />
    </Suspense>
  )
}
