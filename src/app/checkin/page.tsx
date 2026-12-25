'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  LogIn,
  QrCode,
  ShieldAlert,
  UserCheck,
} from 'lucide-react'
import { AppShell } from '@/components/AppShell'
import { QrCameraScanner } from '@/components/QrCameraScanner'
import { getOrCreateDeviceToken } from '@/lib/alerts'
import { formatShortShift, type ShiftType, type UserSummary } from '@/lib/types'

interface CheckinQueueInfo {
  id: string
  title: string
  date: string
  shift: ShiftType | null
  status: string
  minutesPerTurn: number
  totalEntries: number
}

interface StudentPreview {
  id: string
  rollNo: string
  name: string
  phone: string
  avatarUrl: string | null
  gender: string
  shift: ShiftType
  alreadyInQueue: boolean
  existingEntry: {
    id: string
    serialNo: number
    status: string
  } | null
}

function CheckInContent() {
  const searchParams = useSearchParams()
  const urlToken = searchParams.get('token') || ''

  const [user, setUser] = useState<UserSummary | null>(null)
  const [authLoaded, setAuthLoaded] = useState(false)
  const [scannedToken, setScannedToken] = useState(urlToken)
  const [adminRollNo, setAdminRollNo] = useState('')
  const [queueInfo, setQueueInfo] = useState<CheckinQueueInfo | null>(null)
  const [tokenValid, setTokenValid] = useState(false)
  const [studentPreview, setStudentPreview] = useState<StudentPreview | null>(null)
  const [submitError, setSubmitError] = useState('')
  const [confirmed, setConfirmed] = useState<{
    serialNo: number
    name: string
    rollNo: string
  } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => {
        setUser(d.user || null)
        setAuthLoaded(true)
      })
      .catch(() => setAuthLoaded(true))
  }, [])

  const inspectCheckin = useCallback(async () => {
    if (!authLoaded || !user) return
    try {
      const params = new URLSearchParams()
      if (scannedToken.trim()) params.set('token', scannedToken.trim())
      if (user.role === 'ADMIN' && adminRollNo.trim()) {
        params.set('rollNo', adminRollNo.trim().toUpperCase())
      }

      const res = await fetch(`/api/checkin?${params.toString()}`, { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setQueueInfo(data.queue || null)
      setTokenValid(Boolean(data.tokenValid))
      setStudentPreview(data.studentPreview || null)
    } catch {
      // Ignore transient lookup failures
    }
  }, [authLoaded, user, scannedToken, adminRollNo])

  useEffect(() => {
    const t = window.setTimeout(inspectCheckin, 150)
    return () => window.clearTimeout(t)
  }, [inspectCheckin])

  async function handleCheckIn(e: React.FormEvent) {
    e.preventDefault()
    if (!user) return
    setSubmitError('')
    setSubmitting(true)
    try {
      const deviceToken = getOrCreateDeviceToken()
      const res = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: scannedToken.trim() || undefined,
          queueId: !scannedToken.trim() && user.role === 'ADMIN' ? queueInfo?.id : undefined,
          rollNo:
            user.role === 'ADMIN'
              ? adminRollNo.trim().toUpperCase()
              : user.rollNo,
          deviceToken,
          method: user.role === 'ADMIN' ? 'ADMIN' : 'QR',
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setSubmitError(data.error || 'Could not complete check-in.')
      } else {
        setConfirmed({
          serialNo: data.entry.serialNo,
          name: data.entry.student.name,
          rollNo: data.entry.student.rollNo,
        })
      }
    } finally {
      setSubmitting(false)
    }
  }

  const nextParam = urlToken
    ? `/checkin?token=${encodeURIComponent(urlToken)}`
    : '/checkin'

  return (
    <AppShell user={user}>
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <div className="section-header">
          <div>
            <h1 className="page-title">QR Check-In</h1>
            <p className="page-subtitle">
              Log in to your account and physically scan today’s QR code shared by the Admin/Captain
            </p>
          </div>
        </div>

        {!authLoaded ? (
          <div className="card card-pad" style={{ textAlign: 'center', padding: 36 }}>
            Checking your session...
          </div>
        ) : !user ? (
          /* Must Log In First */
          <div className="card card-pad" style={{ textAlign: 'center', padding: '32px 22px' }}>
            <Lock size={44} color="#1d4ed8" style={{ margin: '0 auto 12px' }} />
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Sign In Required</h2>
            <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginTop: 8, marginBottom: 18 }}>
              Students cannot join a driving queue without logging into their account first.
              {urlToken ? ' After signing in, your scanned QR session will be ready automatically.' : ''}
            </p>
            <Link
              href={`/login?next=${encodeURIComponent(nextParam)}`}
              className="btn btn-primary btn-lg"
            >
              <LogIn size={17} />
              <span>Sign In With Mobile No &amp; Password</span>
            </Link>
          </div>
        ) : confirmed ? (
          /* Confirmed Check-in */
          <div className="card card-pad" style={{ textAlign: 'center', padding: '32px 24px' }}>
            <CheckCircle2 size={54} color="#059669" style={{ margin: '0 auto 12px' }} />
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800 }}>You Are In The Queue!</h2>
            <p style={{ color: 'var(--ink-secondary)', marginTop: 6 }}>
              {confirmed.name} (Roll {confirmed.rollNo})
            </p>
            <div
              className="mono"
              style={{
                display: 'inline-block',
                margin: '18px auto',
                padding: '12px 26px',
                borderRadius: 14,
                background: 'var(--emerald-soft)',
                border: '1px solid var(--emerald-border)',
                color: '#065f46',
                fontSize: '1.8rem',
                fontWeight: 800,
              }}
            >
              Serial #{confirmed.serialNo}
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', marginBottom: 20 }}>
              Keep the app open anywhere — you will receive real-time toast and banner warnings with your estimated time as your turn approaches.
            </p>
            <Link href="/" className="btn btn-primary btn-lg">
              <span>View Live Queue</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        ) : (
          <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Logged-in Student/Moderator Profile OR Admin Roll Input */}
            {user.role !== 'ADMIN' ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--primary-soft)',
                  border: '1px solid #bfdbfe',
                }}
              >
                <img
                  className="avatar-md"
                  src={
                    user.avatarUrl ||
                    `/api/avatar?roll=${encodeURIComponent(user.rollNo)}&name=${encodeURIComponent(user.name)}`
                  }
                  alt={user.name}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800 }}>{user.name}</span>
                    <span className="badge badge-blue mono">Roll {user.rollNo}</span>
                    {user.role === 'MODERATOR' && (
                      <span className="badge badge-blue">Moderator</span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                    {user.phone} · {formatShortShift(user.shift)}
                  </div>
                  {studentPreview?.alreadyInQueue && studentPreview.existingEntry && (
                    <span className="badge badge-emerald" style={{ marginTop: 6 }}>
                      Already Checked In · Serial #{studentPreview.existingEntry.serialNo} ({studentPreview.existingEntry.status})
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--emerald-soft)',
                  border: '1px solid var(--emerald-border)',
                  fontSize: '0.84rem',
                  color: '#065f46',
                }}
              >
                <strong>Admin / Captain Mode:</strong> Add any student who doesn’t have mobile data by entering their Roll No below (or from the Live Queue board).
              </div>
            )}

            {/* Physical QR Scanner for Students & Moderators */}
            {user.role !== 'ADMIN' && (
              <div>
                {tokenValid && queueInfo ? (
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      background: 'var(--emerald-soft)',
                      border: '1px solid var(--emerald-border)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 800, color: '#065f46' }}>{queueInfo.title}</span>
                      <span className="badge badge-emerald">QR Verified</span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#065f46', marginTop: 4 }}>
                      {queueInfo.date} · {formatShortShift(queueInfo.shift)} · {queueInfo.minutesPerTurn} min/turn · {queueInfo.totalEntries} in queue
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {scannedToken && !tokenValid && (
                      <div
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          background: 'var(--crimson-soft)',
                          border: '1px solid var(--crimson-border)',
                          color: '#991b1b',
                          fontSize: '0.84rem',
                        }}
                      >
                        The scanned QR code is expired or not for an open queue today. Please scan today’s active QR code from the Admin/Captain.
                      </div>
                    )}
                    <QrCameraScanner
                      onScanToken={(tok) => {
                        setSubmitError('')
                        setScannedToken(tok)
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Admin Manual Roll Lookup Form */}
            {user.role === 'ADMIN' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {queueInfo && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: 'var(--surface-muted)',
                      border: '1px solid var(--border)',
                      fontSize: '0.84rem',
                    }}
                  >
                    <strong>Active Session:</strong> {queueInfo.title} ({queueInfo.date})
                  </div>
                )}
                <div className="field">
                  <label className="label">Student Roll Number</label>
                  <input
                    className="input mono"
                    placeholder="Enter Roll No e.g. 199 or 03"
                    value={adminRollNo}
                    onChange={(e) => setAdminRollNo(e.target.value.toUpperCase())}
                  />
                </div>
                {studentPreview && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: 10,
                      borderRadius: 10,
                      background: 'var(--primary-soft)',
                      border: '1px solid #bfdbfe',
                    }}
                  >
                    <img
                      className="avatar-md"
                      src={
                        studentPreview.avatarUrl ||
                        `/api/avatar?roll=${encodeURIComponent(studentPreview.rollNo)}&name=${encodeURIComponent(studentPreview.name)}`
                      }
                      alt={studentPreview.name}
                    />
                    <div>
                      <div style={{ fontWeight: 800 }}>
                        {studentPreview.name} (Roll {studentPreview.rollNo})
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                        {studentPreview.phone} · {formatShortShift(studentPreview.shift)}
                      </div>
                      {studentPreview.alreadyInQueue && studentPreview.existingEntry && (
                        <span className="badge badge-amber" style={{ marginTop: 4 }}>
                          Already Serial #{studentPreview.existingEntry.serialNo}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {submitError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--crimson-soft)',
                  border: '1px solid var(--crimson-border)',
                  color: '#991b1b',
                  fontSize: '0.84rem',
                }}
              >
                <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleCheckIn}>
              <button
                type="submit"
                className="btn btn-primary btn-lg"
                style={{ width: '100%' }}
                disabled={
                  submitting ||
                  (user.role !== 'ADMIN' &&
                    (!tokenValid || Boolean(studentPreview?.alreadyInQueue))) ||
                  (user.role === 'ADMIN' &&
                    (!studentPreview || Boolean(studentPreview.alreadyInQueue) || !queueInfo))
                }
              >
                <UserCheck size={18} />
                <span>
                  {submitting
                    ? 'Joining Queue...'
                    : studentPreview?.alreadyInQueue
                    ? 'Already in Today’s Queue'
                    : user.role !== 'ADMIN' && !tokenValid
                    ? 'Scan Today’s QR Code First'
                    : 'Confirm & Join Queue (FCFS)'}
                </span>
              </button>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  )
}

export default function CheckInPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: 40, textAlign: 'center' }}>
          <QrCode size={28} />
          <p style={{ marginTop: 8 }}>Loading QR Check-In...</p>
        </div>
      }
    >
      <CheckInContent />
    </Suspense>
  )
}
