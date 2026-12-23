'use client'

import { useCallback, useEffect, useState } from 'react'
import { History, Search, RefreshCw } from 'lucide-react'
import { AppShell } from '@/components/AppShell'
import {
  formatClockTime,
  formatDuration,
  formatShortShift,
  type EntryStatus,
  type ShiftType,
  type UserSummary,
} from '@/lib/types'

interface LogEntry {
  id: string
  serialNo: number
  status: EntryStatus
  checkInMethod: string
  checkedInAt: string
  turnStartedAt: string | null
  turnEndedAt: string | null
  allocatedSeconds: number
  durationSeconds: number | null
  overtimeSeconds: number | null
  notes: string | null
  queue: {
    id: string
    date: string
    title: string
    shift: ShiftType | null
    minutesPerTurn: number
  }
  student: {
    id: string
    rollNo: string
    name: string
    avatarUrl: string | null
    shift: ShiftType
    gender: string
  }
}

interface LogsSummary {
  totalLogs: number
  completedCount: number
  avgDurationSeconds: number
  overtimeCount: number
}

export default function LogsPage() {
  const [user, setUser] = useState<UserSummary | null>(null)
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [availableDates, setAvailableDates] = useState<string[]>([])
  const [summary, setSummary] = useState<LogsSummary>({
    totalLogs: 0,
    completedCount: 0,
    avgDurationSeconds: 0,
    overtimeCount: 0,
  })

  const [dateFilter, setDateFilter] = useState('')
  const [shiftFilter, setShiftFilter] = useState<ShiftType | 'ALL'>('ALL')
  const [statusFilter, setStatusFilter] = useState<EntryStatus | 'ALL'>('ALL')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => setUser(d.user || null))
      .catch(() => {})
  }, [])

  const loadLogs = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (dateFilter) params.set('date', dateFilter)
      if (shiftFilter !== 'ALL') params.set('shift', shiftFilter)
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      if (search.trim()) params.set('q', search.trim())

      const res = await fetch(`/api/logs?${params.toString()}`, { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setEntries(data.entries || [])
      setAvailableDates(data.availableDates || [])
      if (data.summary) setSummary(data.summary)
    } finally {
      setLoading(false)
    }
  }, [dateFilter, shiftFilter, statusFilter, search])

  useEffect(() => {
    const t = window.setTimeout(loadLogs, 180)
    return () => window.clearTimeout(t)
  }, [loadLogs])

  return (
    <AppShell user={user}>
      <div className="section-header">
        <div>
          <h1 className="page-title">Daily Driving Logs</h1>
          <p className="page-subtitle">
            Permanent database log visible to all students &amp; instructor — start time, end time, duration &amp; serial #
          </p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={loadLogs}>
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-label">Logged Entries</div>
          <div className="stat-value mono">{summary.totalLogs}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Completed Turns</div>
          <div className="stat-value mono" style={{ color: 'var(--emerald)' }}>
            {summary.completedCount}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Avg Turn Time</div>
          <div className="stat-value mono">{formatDuration(summary.avgDurationSeconds)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Overtime Turns</div>
          <div className="stat-value mono" style={{ color: 'var(--amber)' }}>
            {summary.overtimeCount}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <div className="search-box">
            <Search size={16} />
            <input
              className="input"
              type="search"
              placeholder="Search name, roll no, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by date"
          >
            <option value="">All Dates</option>
            {availableDates.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value as ShiftType | 'ALL')}
            aria-label="Filter by shift"
          >
            <option value="ALL">All Shifts (50)</option>
            <option value="SHIFT_1">Shift 1 (Morning)</option>
            <option value="SHIFT_2">Shift 2 (Afternoon)</option>
          </select>

          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as EntryStatus | 'ALL')}
            aria-label="Filter by status"
          >
            <option value="ALL">All Statuses</option>
            <option value="COMPLETED">Completed (Done)</option>
            <option value="IN_PROGRESS">Driving Now</option>
            <option value="WAITING">Waiting</option>
            <option value="SKIPPED">Skipped / Absent</option>
          </select>
        </div>
      </div>

      {/* Logs Table */}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Date / Session</th>
              <th>Serial</th>
              <th>Student</th>
              <th>Shift</th>
              <th>Start Time</th>
              <th>End Time</th>
              <th>Total Taken</th>
              <th>Overtime (+/-)</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 32, color: 'var(--ink-muted)' }}>
                  Loading daily driving logs...
                </td>
              </tr>
            ) : entries.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 36, color: 'var(--ink-muted)' }}>
                  <History size={28} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
                  <div>No log records match your current filters.</div>
                </td>
              </tr>
            ) : (
              entries.map((entry) => {
                const diff =
                  entry.durationSeconds !== null
                    ? entry.durationSeconds - entry.allocatedSeconds
                    : null
                return (
                  <tr key={entry.id}>
                    <td>
                      <div className="mono" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                        {entry.queue.date}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                        {entry.queue.title}
                      </div>
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      #{entry.serialNo}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <img
                          className="avatar-md"
                          style={{ width: 34, height: 34, borderRadius: 9 }}
                          src={
                            entry.student.avatarUrl ||
                            `/api/avatar?roll=${encodeURIComponent(entry.student.rollNo)}&name=${encodeURIComponent(entry.student.name)}`
                          }
                          alt={entry.student.name}
                        />
                        <div>
                          <div style={{ fontWeight: 700 }}>{entry.student.name}</div>
                          <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                            {entry.student.rollNo} · {entry.checkInMethod}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-slate">{formatShortShift(entry.student.shift)}</span>
                    </td>
                    <td className="mono" style={{ fontSize: '0.82rem' }}>
                      {formatClockTime(entry.turnStartedAt)}
                    </td>
                    <td className="mono" style={{ fontSize: '0.82rem' }}>
                      {formatClockTime(entry.turnEndedAt)}
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {entry.durationSeconds !== null ? formatDuration(entry.durationSeconds) : '—'}
                    </td>
                    <td className="mono">
                      {diff !== null ? (
                        <span
                          style={{
                            fontWeight: 700,
                            color: diff > 0 ? 'var(--crimson)' : 'var(--emerald)',
                          }}
                        >
                          {formatDuration(diff, true)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          entry.status === 'COMPLETED'
                            ? 'badge-emerald'
                            : entry.status === 'IN_PROGRESS'
                            ? 'badge-blue'
                            : entry.status === 'SKIPPED'
                            ? 'badge-amber'
                            : 'badge-slate'
                        }`}
                      >
                        {entry.status === 'COMPLETED' ? 'Done' : entry.status}
                      </span>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  )
}
