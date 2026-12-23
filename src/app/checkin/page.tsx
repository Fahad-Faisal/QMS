'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  CheckCircle2,
  QrCode,
  ShieldAlert,
  UserCheck,
  ArrowRight,
  Lock,
} from 'lucide-react'
import { AppShell } from '@/components/AppShell'
import { getOrCreateDeviceToken } from '@/lib/alerts'
import { formatShortShift, type ShiftType, type UserSummary } from '@/lib/types'

interface CheckinQueueInfo {
  id: string
  title: string
  date: string
  shift: ShiftType | null
  status: string
  minutesPerTurn: number
  qrToken: string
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
  const [token, setToken] = useState(urlToken)
  const [rollNo, setRollNo] = useState('')
  const [queueInfo, setQueueInfo] = useState<CheckinQueueInfo | null>(null)
  const [tokenValid, setTokenValid] = useState(false)
  const [studentPreview, setStudentPreview] = useState<StudentPreview | null>(null)
  const [lookupError, setLookupError] = useState('')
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
        if (d.user?.role === 'STUDENT') {
          setRollNo(d.user.rollNo)
        }
      })
      .catch(() => {})
  }, [])

  // Fetch queue info & auto-fill student details as Roll No is entered
  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams()
        if (token.trim()) params.set('token', token.trim())
        if (rollNo.trim()) params.set('rollNo', rollNo.trim().toUpperCase())

        const res = await fetch(`/api/checkin?${params.toString()}`, { cache: 'no-store' })
        const data = await res.json()
        setQueueInfo(data.queue || null)
        setTokenValid(Boolean(data.tokenValid))
        setStudentPreview(data.studentPreview || null)
        if (rollNo.trim().length >= 3 && !data.studentPreview) {
          setLookupError(`No active student found for Roll No "${rollNo.trim().toUpperCase()}"`)
        } else {
          setLookupError('')
        }
      } catch {
        setLookupError('Unable to verify Roll No right now.')
      }
    }, 200)
    return () => window.clearTimeout(timer)
  }, [token, rollNo])

  async function handleCheckIn(e: React.FormEvent) {
    e.preventDefault()
    setSubmitError('')
    setSubmitting(true)
    try {
      const deviceToken = getOrCreateDeviceToken()
      const res = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token.trim() || undefined,
          queueId: !token.trim() && user?.role === 'ADMIN' ? queueInfo?.id : undefined,
          rollNo: rollNo.trim().toUpperCase(),
          deviceToken,
          method: urlToken ? 'QR' : 'MANUAL',
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setSubmitError(data.error || 'Could not complete check-in.')
      } else {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('drivequeue_last_roll', data.entry.student.rollNo)
        }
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

  return (
    <AppShell user={user}>
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <div className="section-header">
          <div>
            <h1 className="page-title">Ground Check-In</h1>
            <p className="page-subtitle">
              Scan the session QR code or enter your Roll No for FCFS serial assignment
            </p>
          </div>
        </div>

        {confirmed ? (
          <div className="card card-pad" style={{ textAlign: 'center', padding: '32px 24px' }}>
            <CheckCircle2 size={54} color="#059669" style={{ margin: '0 auto 12px' }} />
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800 }}>You Are In The Queue!</h2>
            <p style={{ color: 'var(--ink-secondary)', marginTop: 6 }}>
              {confirmed.name} ({confirmed.rollNo})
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
              Stay on the Live Queue screen to track the countdown timer and receive turn-approaching alerts.
            </p>
            <Link href="/" className="btn btn-primary btn-lg">
              <span>View Live Queue</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        ) : (
          <div className="card card-pad">
            {/* Session Banner */}
            {queueInfo ? (
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--surface-muted)',
                  border: '1px solid var(--border)',
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ fontWeight: 800 }}>{queueInfo.title}</div>
                  <span className={`badge ${tokenValid ? 'badge-emerald' : 'badge-amber'}`}>
                    {tokenValid ? 'QR Verified' : 'Session Found'}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                  {queueInfo.date} · {formatShortShift(queueInfo.shift)} · {queueInfo.minutesPerTurn} min/turn · {queueInfo.totalEntries} checked in
                </div>
              </div>
            ) : (
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--amber-soft)',
                  border: '1px solid var(--amber-border)',
                  color: '#92400e',
                  marginBottom: 16,
                  fontSize: '0.86rem',
                }}
              >
                No active queue matched that code. Ask the instructor to open today’s queue or show the QR code.
              </div>
            )}

            <form onSubmit={handleCheckIn} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label className="label">
                  Session QR Code Token {user?.role === 'ADMIN' ? '(Optional for Admin)' : '(From Ground QR)'}
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    className="input mono"
                    placeholder="e.g. DRIVE-TODAY-01"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    required={user?.role !== 'ADMIN'}
                  />
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Lock size={12} />
                  Anti-cheat: Each phone/browser can check in one student per session.
                </span>
              </div>

              <div className="field">
                <label className="label">Student Roll Number (Auto-fills profile)</label>
                <input
                  className="input mono"
                  placeholder="Enter Roll No e.g. DL-001 to DL-050"
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value.toUpperCase())}
                  disabled={user?.role === 'STUDENT'}
                  required
                />
              </div>

              {lookupError && (
                <div style={{ fontSize: '0.82rem', color: 'var(--crimson)' }}>{lookupError}</div>
              )}

              {/* Auto-filled Student Card */}
              {studentPreview && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 14,
                    borderRadius: 12,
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
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 800, fontSize: '1rem' }}>{studentPreview.name}</span>
                      <span className="badge badge-blue mono">{studentPreview.rollNo}</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                      Phone: {studentPreview.phone} · {formatShortShift(studentPreview.shift)}
                    </div>
                    {studentPreview.alreadyInQueue && studentPreview.existingEntry && (
                      <div style={{ marginTop: 6 }}>
                        <span className="badge badge-emerald">
                          Already Checked In · Serial #{studentPreview.existingEntry.serialNo} ({studentPreview.existingEntry.status})
                        </span>
                      </div>
                    )}
                  </div>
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

              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={
                  submitting ||
                  !studentPreview ||
                  studentPreview.alreadyInQueue ||
                  (!tokenValid && user?.role !== 'ADMIN')
                }
              >
                <UserCheck size={18} />
                <span>
                  {submitting
                    ? 'Joining Queue...'
                    : studentPreview?.alreadyInQueue
                    ? 'Already Added to Queue'
                    : 'Confirm & Join Queue (FCFS)'}
                </span>
              </button>

              {!user && (
                <div style={{ textAlign: 'center', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  Have Google OAuth linked?{' '}
                  <Link href="/login" style={{ color: 'var(--primary)', fontWeight: 700 }}>
                    Sign in to auto-fill your Roll No
                  </Link>
                </div>
              )}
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
