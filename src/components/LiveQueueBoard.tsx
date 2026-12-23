'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  MoveDown,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  SkipForward,
  Square,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { AppShell } from './AppShell'
import { CountdownTimer } from './CountdownTimer'
import {
  formatClockTime,
  formatDuration,
  formatShortClock,
  formatShortShift,
  type QueueSessionDTO,
  type QueueStatus,
  type ShiftType,
  type UserSummary,
} from '@/lib/types'
import {
  playChime,
  requestBrowserNotificationPermission,
  triggerBrowserNotification,
} from '@/lib/alerts'

interface LiveQueueBoardProps {
  initialUser: UserSummary | null
  initialQueues: QueueSessionDTO[]
  initialServerTime: string
}

interface QuickStudentPreview {
  id: string
  rollNo: string
  name: string
  phone: string
  avatarUrl: string | null
  shift: ShiftType
  alreadyInQueue: boolean
}

export function LiveQueueBoard({
  initialUser,
  initialQueues,
  initialServerTime,
}: LiveQueueBoardProps) {
  const [user] = useState<UserSummary | null>(initialUser)
  const [queues, setQueues] = useState<QueueSessionDTO[]>(initialQueues)
  const [selectedQueueId, setSelectedQueueId] = useState<string>(() => {
    const active = initialQueues.find((q) => q.status === 'ACTIVE' || q.status === 'OPEN')
    return active?.id || initialQueues[0]?.id || ''
  })
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(
    () => new Date(initialServerTime).getTime() - Date.now()
  )
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [searchQuery, setSearchQuery] = useState('')
  const [tabFilter, setTabFilter] = useState<'ACTIVE' | 'DONE' | 'ALL'>('ALL')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [notifPermission, setNotifPermission] = useState<string>('default')
  const [rememberedRoll, setRememberedRoll] = useState<string>('')
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)

  // Modals
  const [showQrModal, setShowQrModal] = useState(false)
  const [qrData, setQrData] = useState<{ dataUrl: string; checkInUrl: string; qrToken: string } | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)

  // Quick manual add by Roll No (Admin)
  const [quickRoll, setQuickRoll] = useState('')
  const [quickPreview, setQuickPreview] = useState<QuickStudentPreview | null>(null)
  const [quickLookupError, setQuickLookupError] = useState('')

  // Create Queue Form
  const todayDefault = new Date().toISOString().slice(0, 10)
  const [newTitle, setNewTitle] = useState('Daily Driving Practice — Shift 1')
  const [newDate, setNewDate] = useState(todayDefault)
  const [newShift, setNewShift] = useState<ShiftType | 'ALL'>('SHIFT_1')
  const [newStart, setNewStart] = useState('08:30')
  const [newEnd, setNewEnd] = useState('11:30')
  const [newMinutes, setNewMinutes] = useState(10)

  // Edit Queue Form
  const [editTitle, setEditTitle] = useState('')
  const [editStart, setEditStart] = useState('')
  const [editEnd, setEditEnd] = useState('')
  const [editMinutes, setEditMinutes] = useState(10)
  const [editStatus, setEditStatus] = useState<QueueStatus>('ACTIVE')

  const lastAlertIdRef = useRef<string | null>(null)
  const isAdmin = user?.role === 'ADMIN'

  const showToast = useCallback((msg: string, error = false) => {
    setToast({ msg, error })
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev))
    }, 3600)
  }, [])

  useEffect(() => {
    const t = window.setTimeout(() => {
      if ('Notification' in window) {
        setNotifPermission(Notification.permission)
      }
      setRememberedRoll(window.localStorage.getItem('drivequeue_last_roll') || '')
    }, 0)
    return () => window.clearTimeout(t)
  }, [])

  const refreshQueues = useCallback(async () => {
    try {
      const res = await fetch('/api/queues', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { queues: QueueSessionDTO[]; serverTime: string }
      setQueues(data.queues)
      setClockOffsetMs(new Date(data.serverTime).getTime() - Date.now())
      setSelectedQueueId((prev) => {
        if (prev && data.queues.some((q) => q.id === prev)) return prev
        const active = data.queues.find((q) => q.status === 'ACTIVE' || q.status === 'OPEN')
        return active?.id || data.queues[0]?.id || ''
      })
    } catch {
      // Ignore transient network errors during polling
    }
  }, [])

  useEffect(() => {
    const id = window.setInterval(refreshQueues, 2500)
    const tickId = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => {
      window.clearInterval(id)
      window.clearInterval(tickId)
    }
  }, [refreshQueues])

  const activeQueue = useMemo(
    () => queues.find((q) => q.id === selectedQueueId) || queues[0] || null,
    [queues, selectedQueueId]
  )

  const currentDriver = useMemo(
    () => activeQueue?.entries.find((e) => e.status === 'IN_PROGRESS') || null,
    [activeQueue]
  )

  const waitingList = useMemo(
    () => activeQueue?.entries.filter((e) => e.status === 'WAITING') || [],
    [activeQueue]
  )

  const completedList = useMemo(
    () => activeQueue?.entries.filter((e) => e.status === 'COMPLETED') || [],
    [activeQueue]
  )

  const skippedList = useMemo(
    () => activeQueue?.entries.filter((e) => e.status === 'SKIPPED') || [],
    [activeQueue]
  )

  const watchedRoll = user?.role === 'STUDENT' ? user.rollNo : rememberedRoll

  const myEntry = useMemo(() => {
    if (!activeQueue || !watchedRoll) return null
    return (
      activeQueue.entries.find(
        (e) => e.student.rollNo.toUpperCase() === watchedRoll.toUpperCase()
      ) || null
    )
  }, [activeQueue, watchedRoll])

  const myWaitingIndex = useMemo(() => {
    if (!myEntry || myEntry.status !== 'WAITING') return -1
    return waitingList.findIndex((e) => e.id === myEntry.id)
  }, [myEntry, waitingList])

  const myLatestAlert = useMemo(() => {
    if (!activeQueue || !myEntry) return null
    return (
      activeQueue.alerts.find((a) => a.entryId === myEntry.id && !a.acknowledged) || null
    )
  }, [activeQueue, myEntry])

  // Trigger chime & browser notification when a new alert arrives for this student
  useEffect(() => {
    if (!myLatestAlert) return
    if (lastAlertIdRef.current !== myLatestAlert.id) {
      lastAlertIdRef.current = myLatestAlert.id
      if (soundEnabled) {
        playChime(myLatestAlert.positionAhead === 1)
      }
      triggerBrowserNotification('DriveQueue — Your Turn is Approaching!', myLatestAlert.message)
    }
  }, [myLatestAlert, soundEnabled])

  // Quick student lookup as Admin types Roll No
  useEffect(() => {
    if (!isAdmin || !activeQueue) return
    const trimmed = quickRoll.trim().toUpperCase()
    if (trimmed.length < 2) return
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/checkin?queueId=${encodeURIComponent(activeQueue.id)}&rollNo=${encodeURIComponent(trimmed)}`
        )
        const data = await res.json()
        if (data.studentPreview) {
          setQuickPreview(data.studentPreview)
          setQuickLookupError('')
        } else {
          setQuickPreview(null)
          setQuickLookupError(`No student found for ${trimmed}`)
        }
      } catch {
        setQuickPreview(null)
      }
    }, 220)
    return () => window.clearTimeout(timer)
  }, [quickRoll, isAdmin, activeQueue])

  async function openQrModal() {
    if (!activeQueue) return
    setShowQrModal(true)
    const res = await fetch(`/api/queues/${activeQueue.id}/qr`)
    if (res.ok) {
      const data = await res.json()
      setQrData(data)
    }
  }

  function openEditModal() {
    if (!activeQueue) return
    setEditTitle(activeQueue.title)
    const st = new Date(activeQueue.startTime)
    const et = new Date(activeQueue.estimatedEndTime)
    setEditStart(`${String(st.getHours()).padStart(2, '0')}:${String(st.getMinutes()).padStart(2, '0')}`)
    setEditEnd(`${String(et.getHours()).padStart(2, '0')}:${String(et.getMinutes()).padStart(2, '0')}`)
    setEditMinutes(activeQueue.minutesPerTurn)
    setEditStatus(activeQueue.status)
    setShowEditModal(true)
  }

  async function handleCreateQueue(e: React.FormEvent) {
    e.preventDefault()
    setBusyAction('create')
    try {
      const startIso = new Date(`${newDate}T${newStart}:00`).toISOString()
      const endIso = new Date(`${newDate}T${newEnd}:00`).toISOString()
      const res = await fetch('/api/queues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: newDate,
          title: newTitle,
          shift: newShift,
          startTime: startIso,
          estimatedEndTime: endIso,
          minutesPerTurn: newMinutes,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.error || 'Failed to create queue', true)
      } else {
        setShowCreateModal(false)
        setSelectedQueueId(data.queue.id)
        await refreshQueues()
        showToast('New daily queue created with QR code!')
      }
    } finally {
      setBusyAction(null)
    }
  }

  async function handleEditQueue(e: React.FormEvent, regenerateQr = false) {
    e.preventDefault()
    if (!activeQueue) return
    setBusyAction('edit')
    try {
      const startIso = new Date(`${activeQueue.date}T${editStart}:00`).toISOString()
      const endIso = new Date(`${activeQueue.date}T${editEnd}:00`).toISOString()
      const res = await fetch(`/api/queues/${activeQueue.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle,
          startTime: startIso,
          estimatedEndTime: endIso,
          minutesPerTurn: editMinutes,
          status: editStatus,
          regenerateQr,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.error || 'Failed to update queue', true)
      } else {
        setShowEditModal(false)
        await refreshQueues()
        showToast(regenerateQr ? 'Queue updated & new QR generated!' : 'Queue settings updated!')
      }
    } finally {
      setBusyAction(null)
    }
  }

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!activeQueue || !quickRoll.trim()) return
    setBusyAction('quickAdd')
    try {
      const res = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queueId: activeQueue.id,
          rollNo: quickRoll.trim().toUpperCase(),
          method: 'ADMIN',
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.error || 'Could not add student', true)
      } else {
        setQuickRoll('')
        setQuickPreview(null)
        await refreshQueues()
        showToast(`Added ${data.entry.student.name} at Serial #${data.entry.serialNo}`)
      }
    } finally {
      setBusyAction(null)
    }
  }

  async function handleEntryAction(
    entryId: string,
    action: 'START' | 'STOP_FINISH' | 'FINISH_AND_NEXT' | 'MOVE_TO_BOTTOM' | 'MARK_SKIPPED' | 'REMOVE',
    autoFinishCurrent = false
  ) {
    if (!activeQueue) return
    setBusyAction(`${entryId}-${action}`)
    try {
      const res = await fetch(`/api/queues/${activeQueue.id}/entries/${entryId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, autoFinishCurrent }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.error || 'Action failed', true)
      } else {
        await refreshQueues()
        if (action === 'START') showToast('Turn timer started!')
        else if (action === 'STOP_FINISH') showToast('Turn marked Done!')
        else if (action === 'FINISH_AND_NEXT') showToast('Finished & started next driver!')
        else if (action === 'MOVE_TO_BOTTOM') showToast('Moved missing student to bottom of queue')
        else if (action === 'MARK_SKIPPED') showToast('Marked absent / skipped')
        else if (action === 'REMOVE') showToast('Removed from queue')
      }
    } finally {
      setBusyAction(null)
    }
  }

  async function handleNotifyNext(count: 1 | 2 | 3, entryId?: string) {
    if (!activeQueue) return
    setBusyAction(`notify-${entryId || count}`)
    try {
      const res = await fetch(`/api/queues/${activeQueue.id}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entryId ? { entryId } : { count }),
      })
      const data = await res.json()
      if (!res.ok) {
        showToast(data.error || 'Could not notify', true)
      } else {
        await refreshQueues()
        const names = (data.students as Array<{ name: string }>).map((s) => s.name).join(', ')
        showToast(`Notified ${data.notifiedCount}: ${names}`)
      }
    } finally {
      setBusyAction(null)
    }
  }

  async function acknowledgeAlert(alertId: string) {
    await fetch('/api/alerts/ack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alertId }),
    })
    await refreshQueues()
  }

  async function enableAlerts() {
    const perm = await requestBrowserNotificationPermission()
    setNotifPermission(perm)
    setSoundEnabled(true)
    playChime(false)
    showToast(
      perm === 'granted'
        ? 'Browser & sound alerts enabled!'
        : 'Sound chime enabled for live alerts!'
    )
  }

  const filteredEntries = useMemo(() => {
    if (!activeQueue) return []
    const q = searchQuery.trim().toLowerCase()
    return activeQueue.entries.filter((entry) => {
      if (tabFilter === 'ACTIVE' && entry.status === 'COMPLETED') return false
      if (tabFilter === 'DONE' && entry.status !== 'COMPLETED') return false
      if (!q) return true
      return (
        entry.student.name.toLowerCase().includes(q) ||
        entry.student.rollNo.toLowerCase().includes(q) ||
        entry.student.phone.toLowerCase().includes(q) ||
        String(entry.serialNo) === q
      )
    })
  }, [activeQueue, searchQuery, tabFilter])

  return (
    <AppShell user={user}>
      {/* Top Page Header */}
      <div className="section-header">
        <div>
          <h1 className="page-title">Live Driving Queue</h1>
          <p className="page-subtitle">
            First-Come-First-Served · 50 Students across 2 Shifts · Real-time Countdown
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', maxWidth: '100%' }}>
          {queues.length > 1 && (
            <select
              className="select"
              style={{
                width: '100%',
                maxWidth: 'min(100%, 340px)',
                minWidth: 0,
                textOverflow: 'ellipsis',
              }}
              value={selectedQueueId}
              onChange={(e) => setSelectedQueueId(e.target.value)}
              aria-label="Select queue session"
            >
              {queues.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.date} · {q.title} ({q.status})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => (notifPermission === 'granted' ? setSoundEnabled((s) => !s) : enableAlerts())}
            title="Toggle sound and browser alerts"
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{notifPermission === 'granted' ? 'Alerts On' : 'Enable Alerts'}</span>
          </button>

          {activeQueue && (
            <button type="button" className="btn btn-outline btn-sm" onClick={openQrModal}>
              <QrCode size={15} />
              <span>Session QR</span>
            </button>
          )}

          {isAdmin && (
            <>
              {activeQueue && (
                <button type="button" className="btn btn-outline btn-sm" onClick={openEditModal}>
                  <Edit3 size={15} />
                  <span>Edit Schedule</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowCreateModal(true)}
              >
                <Plus size={15} />
                <span>New Day Queue</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Personalized Approaching Turn Alert Banner */}
      {(myLatestAlert || (myEntry && myEntry.status === 'WAITING' && myWaitingIndex >= 0 && myWaitingIndex < 3)) && (
        <div
          className={`alert-banner ${
            myWaitingIndex === 0 || myLatestAlert?.positionAhead === 1 ? 'urgent' : ''
          }`}
          role="status"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <BellRing size={22} />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                {myLatestAlert
                  ? myLatestAlert.message
                  : myWaitingIndex === 0
                  ? `You are UP NEXT (${myEntry?.student.name} · Serial #${myEntry?.serialNo})!`
                  : `Approaching Turn: #${myWaitingIndex + 1} in waiting line (Serial #${myEntry?.serialNo})`}
              </div>
              <div style={{ fontSize: '0.82rem', opacity: 0.86 }}>
                Estimated wait:{' '}
                {myWaitingIndex <= 0
                  ? 'Please stand by near the driving car.'
                  : `~${myWaitingIndex * (activeQueue?.minutesPerTurn || 10)} min`}
              </div>
            </div>
          </div>
          {myLatestAlert && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => acknowledgeAlert(myLatestAlert.id)}
            >
              Got it
            </button>
          )}
        </div>
      )}

      {!activeQueue ? (
        <div className="card card-pad empty-state">
          <QrCode size={42} style={{ margin: '0 auto 12px', opacity: 0.45 }} />
          <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--ink)' }}>
            No Queue Session Created Yet
          </h2>
          <p style={{ marginTop: 6, marginBottom: 18 }}>
            {isAdmin
              ? 'Create today’s queue session to generate a QR code and start FCFS check-in.'
              : 'The instructor has not opened today’s driving queue yet. Check back shortly.'}
          </p>
          {isAdmin && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus size={16} />
              Create Today’s Queue
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid-4" style={{ marginBottom: 18 }}>
            <div className="stat-card">
              <div className="stat-label">Session Status</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <span
                  className={`badge ${
                    activeQueue.status === 'ACTIVE'
                      ? 'badge-emerald'
                      : activeQueue.status === 'OPEN'
                      ? 'badge-blue'
                      : activeQueue.status === 'PAUSED'
                      ? 'badge-amber'
                      : 'badge-slate'
                  }`}
                >
                  {activeQueue.status}
                </span>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink-secondary)' }}>
                  {formatShortShift(activeQueue.shift)}
                </span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-label">Schedule Window</div>
              <div className="stat-value mono" style={{ fontSize: '1.08rem', marginTop: 8 }}>
                {formatShortClock(activeQueue.startTime)} – {formatShortClock(activeQueue.estimatedEndTime)}
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-label">Time Per Student</div>
              <div className="stat-value mono" style={{ fontSize: '1.18rem', marginTop: 6 }}>
                {activeQueue.minutesPerTurn} min
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-label">Queue Progress</div>
              <div className="stat-value" style={{ fontSize: '1.15rem', marginTop: 6 }}>
                {completedList.length} Done · {waitingList.length} Waiting
              </div>
            </div>
          </div>

          <div className="queue-layout">
            {/* LEFT COLUMN: Spotlight Timer + Serial Queue List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Live Spotlight Driver Stage */}
              <section
                className={`stage-card ${
                  currentDriver?.turnStartedAt &&
                  nowMs + clockOffsetMs - new Date(currentDriver.turnStartedAt).getTime() >
                    currentDriver.allocatedSeconds * 1000
                    ? 'overtime'
                    : ''
                }`}
                aria-label="Current driving turn"
              >
                <div className="stage-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: 999,
                        background: currentDriver ? '#34d399' : '#94a3b8',
                      }}
                    />
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', opacity: 0.85 }}>
                      {currentDriver ? 'Now Behind The Wheel' : 'Ready For Next Driver'}
                    </span>
                  </div>
                  <span className="mono" style={{ fontSize: '0.8rem', opacity: 0.72 }}>
                    {activeQueue.date} · {activeQueue.title}
                  </span>
                </div>

                {currentDriver ? (
                  <>
                    <div className="stage-body">
                      <div className="driver-spotlight">
                        <img
                          className="driver-avatar-lg"
                          src={
                            currentDriver.student.avatarUrl ||
                            `/api/avatar?roll=${encodeURIComponent(currentDriver.student.rollNo)}&name=${encodeURIComponent(currentDriver.student.name)}`
                          }
                          alt={currentDriver.student.name}
                        />
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span
                              className="mono"
                              style={{
                                background: 'rgba(255,255,255,0.12)',
                                padding: '2px 8px',
                                borderRadius: 6,
                                fontSize: '0.78rem',
                                fontWeight: 700,
                              }}
                            >
                              Serial #{currentDriver.serialNo}
                            </span>
                            <span
                              className="mono"
                              style={{ fontSize: '0.82rem', color: '#93c5fd', fontWeight: 700 }}
                            >
                              {currentDriver.student.rollNo}
                            </span>
                            <span style={{ fontSize: '0.78rem', opacity: 0.75 }}>
                              {formatShortShift(currentDriver.student.shift)}
                            </span>
                          </div>
                          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: 4 }}>
                            {currentDriver.student.name}
                          </h2>
                          <div style={{ fontSize: '0.82rem', opacity: 0.75, marginTop: 2 }}>
                            Started at {formatClockTime(currentDriver.turnStartedAt)}
                          </div>
                        </div>
                      </div>

                      <div className="timer-readout">
                        {currentDriver.turnStartedAt && (
                          <CountdownTimer
                            turnStartedAt={currentDriver.turnStartedAt}
                            allocatedSeconds={currentDriver.allocatedSeconds}
                            clockOffsetMs={clockOffsetMs}
                          />
                        )}
                      </div>
                    </div>

                    {isAdmin && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 18 }}>
                        <button
                          type="button"
                          className="btn btn-emerald"
                          disabled={busyAction !== null}
                          onClick={() => handleEntryAction(currentDriver.id, 'STOP_FINISH')}
                        >
                          <Square size={15} />
                          <span>Stop & Mark Done</span>
                        </button>
                        {waitingList.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyAction !== null}
                            onClick={() => handleEntryAction(currentDriver.id, 'FINISH_AND_NEXT')}
                          >
                            <SkipForward size={15} />
                            <span>Finish & Start Next ({waitingList[0].student.rollNo})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-amber"
                          disabled={busyAction !== null}
                          onClick={() => handleEntryAction(currentDriver.id, 'MOVE_TO_BOTTOM')}
                        >
                          <MoveDown size={15} />
                          <span>Missing · Move to Bottom</span>
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                    <div>
                      <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                        {waitingList.length > 0
                          ? `Up Next: ${waitingList[0].student.name} (${waitingList[0].student.rollNo})`
                          : 'No students currently waiting'}
                      </h2>
                      <p style={{ fontSize: '0.86rem', opacity: 0.72, marginTop: 4 }}>
                        {waitingList.length > 0
                          ? `Serial #${waitingList[0].serialNo} · Allocated ${activeQueue.minutesPerTurn} min`
                          : 'Students can scan the session QR code or enter their Roll No to join FCFS.'}
                      </p>
                    </div>
                    {isAdmin && waitingList.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        <button
                          type="button"
                          className="btn btn-emerald"
                          disabled={busyAction !== null}
                          onClick={() => handleEntryAction(waitingList[0].id, 'START')}
                        >
                          <Play size={15} />
                          <span>Start {waitingList[0].student.rollNo}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-amber"
                          disabled={busyAction !== null}
                          onClick={() => handleEntryAction(waitingList[0].id, 'MOVE_TO_BOTTOM')}
                        >
                          <MoveDown size={15} />
                          <span>Missing · Bottom</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Queue Entries List + Search */}
              <section className="card card-pad">
                <div className="section-header" style={{ marginBottom: 14 }}>
                  <div>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                      Serial Queue ({activeQueue.entries.length})
                    </h2>
                    <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                      Strict FCFS order · Absent students moved to bottom can still be started anytime on arrival
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    {(['ALL', 'ACTIVE', 'DONE'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={`btn btn-sm ${tabFilter === t ? 'btn-dark' : 'btn-outline'}`}
                        onClick={() => setTabFilter(t)}
                      >
                        {t === 'ALL' ? 'All' : t === 'ACTIVE' ? 'Waiting' : 'Done'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="search-box" style={{ marginBottom: 14 }}>
                  <Search size={16} />
                  <input
                    className="input"
                    type="search"
                    placeholder="Search queue by name, roll no (e.g. DL-005), phone, or serial #..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                {filteredEntries.length === 0 ? (
                  <div className="empty-state">
                    <p>No matching students in this queue view.</p>
                  </div>
                ) : (
                  <div className="queue-list">
                    {filteredEntries.map((entry) => {
                      const isMe =
                        watchedRoll &&
                        entry.student.rollNo.toUpperCase() === watchedRoll.toUpperCase()
                      const waitPos =
                        entry.status === 'WAITING'
                          ? waitingList.findIndex((w) => w.id === entry.id)
                          : -1
                      const isOvertime = (entry.overtimeSeconds ?? 0) > 0

                      return (
                        <div
                          key={entry.id}
                          className={`queue-row ${isMe ? 'is-me' : ''} ${
                            entry.status === 'WAITING' && entry.notifiedAt ? 'is-notified' : ''
                          } ${entry.status === 'COMPLETED' ? 'is-done' : ''}`}
                        >
                          <div className="queue-row-left">
                            <div className="serial-chip">#{entry.serialNo}</div>
                            <img
                              className="avatar-md"
                              src={
                                entry.student.avatarUrl ||
                                `/api/avatar?roll=${encodeURIComponent(entry.student.rollNo)}&name=${encodeURIComponent(entry.student.name)}`
                              }
                              alt={entry.student.name}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 700, fontSize: '0.94rem' }}>
                                  {entry.student.name}
                                </span>
                                <span className="badge badge-slate mono">{entry.student.rollNo}</span>
                                <span className="badge badge-slate">{formatShortShift(entry.student.shift)}</span>
                                {isMe && <span className="badge badge-blue">You</span>}
                                {entry.status === 'IN_PROGRESS' && (
                                  <span className="badge badge-emerald">Driving Now</span>
                                )}
                                {entry.status === 'COMPLETED' && (
                                  <span className="badge badge-emerald">
                                    <CheckCircle2 size={12} /> Done
                                  </span>
                                )}
                                {entry.status === 'SKIPPED' && (
                                  <span className="badge badge-amber">Absent / Skipped</span>
                                )}
                                {entry.status === 'WAITING' && entry.notifiedAt && (
                                  <span className="badge badge-amber">
                                    <Bell size={12} /> Notified
                                  </span>
                                )}
                              </div>

                              <div
                                style={{
                                  fontSize: '0.79rem',
                                  color: 'var(--ink-muted)',
                                  marginTop: 3,
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: 10,
                                }}
                              >
                                <span>Check-in: {formatShortClock(entry.checkedInAt)} ({entry.checkInMethod})</span>
                                {entry.status === 'WAITING' && waitPos >= 0 && (
                                  <span>
                                    Est. wait: {waitPos === 0 ? 'Next up' : `~${waitPos * activeQueue.minutesPerTurn}m`}
                                  </span>
                                )}
                                {entry.status === 'COMPLETED' && entry.durationSeconds !== null && (
                                  <span className="mono">
                                    Took {formatDuration(entry.durationSeconds)}
                                    {isOvertime && (
                                      <strong style={{ color: '#dc2626', marginLeft: 6 }}>
                                        (+{formatDuration(entry.overtimeSeconds ?? 0)} overtime)
                                      </strong>
                                    )}
                                  </span>
                                )}
                                {entry.notes && <span>· {entry.notes}</span>}
                              </div>
                            </div>
                          </div>

                          <div className="queue-row-actions">
                            {entry.status === 'IN_PROGRESS' && entry.turnStartedAt && (
                              <CountdownTimer
                                turnStartedAt={entry.turnStartedAt}
                                allocatedSeconds={entry.allocatedSeconds}
                                clockOffsetMs={clockOffsetMs}
                                compact
                              />
                            )}

                            {isAdmin && (entry.status === 'WAITING' || entry.status === 'SKIPPED') && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-emerald btn-sm"
                                  disabled={busyAction !== null}
                                  onClick={() => handleEntryAction(entry.id, 'START', true)}
                                  title="Start this student's driving turn immediately"
                                >
                                  <Play size={13} />
                                  <span>Start Now</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  disabled={busyAction !== null}
                                  onClick={() => handleEntryAction(entry.id, 'MOVE_TO_BOTTOM')}
                                  title="Missing? Move to bottom of waiting list"
                                >
                                  <MoveDown size={13} />
                                  <span>Bottom</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  disabled={busyAction !== null}
                                  onClick={() => handleNotifyNext(1, entry.id)}
                                  title="Notify student to prepare"
                                >
                                  <Bell size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  disabled={busyAction !== null}
                                  onClick={() => handleEntryAction(entry.id, 'REMOVE')}
                                  title="Remove from queue"
                                >
                                  <Trash2 size={13} color="#dc2626" />
                                </button>
                              </>
                            )}

                            {isAdmin && entry.status === 'IN_PROGRESS' && (
                              <button
                                type="button"
                                className="btn btn-emerald btn-sm"
                                disabled={busyAction !== null}
                                onClick={() => handleEntryAction(entry.id, 'STOP_FINISH')}
                              >
                                <Square size={13} />
                                <span>Done</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN: Check-in Card, Notify Next 1/2/3, & Admin Quick Roll-No Entry */}
            <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Admin Controls Panel */}
              {isAdmin ? (
                <>
                  {/* Notify Next 1 / 2 / 3 */}
                  <div className="card card-pad">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <BellRing size={18} color="#d97706" />
                      <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>Notify Upcoming Drivers</h3>
                    </div>
                    <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginBottom: 12 }}>
                      Send an instant preparation alert to the next 1, 2, or 3 waiting students on their screens.
                    </p>
                    <div className="grid-3">
                      {([1, 2, 3] as const).map((n) => (
                        <button
                          key={n}
                          type="button"
                          className="btn btn-outline"
                          disabled={waitingList.length === 0 || busyAction !== null}
                          onClick={() => handleNotifyNext(n)}
                        >
                          <Bell size={14} />
                          <span>Next {n}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Manual Roll Number Auto-Fill Add */}
                  <div className="card card-pad">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <UserPlus size={18} color="#1d4ed8" />
                      <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>Manual Roll No Check-In</h3>
                    </div>
                    <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginBottom: 12 }}>
                      Enter a student Roll No (e.g. <span className="mono">DL-008</span>) to auto-fill details and append them to the queue.
                    </p>
                    <form onSubmit={handleQuickAdd} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          className="input mono"
                          placeholder="DL-008"
                          value={quickRoll}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase()
                            setQuickRoll(val)
                            if (val.trim().length < 2) {
                              setQuickPreview(null)
                              setQuickLookupError('')
                            }
                          }}
                        />
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={!quickPreview || quickPreview.alreadyInQueue || busyAction !== null}
                        >
                          Add
                        </button>
                      </div>

                      {quickLookupError && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--crimson)' }}>
                          {quickLookupError}
                        </div>
                      )}

                      {quickPreview && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: 10,
                            borderRadius: 10,
                            background: 'var(--surface-muted)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          <img
                            className="avatar-md"
                            src={
                              quickPreview.avatarUrl ||
                              `/api/avatar?roll=${encodeURIComponent(quickPreview.rollNo)}&name=${encodeURIComponent(quickPreview.name)}`
                            }
                            alt={quickPreview.name}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{quickPreview.name}</div>
                            <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                              {quickPreview.rollNo} · {quickPreview.phone} · {formatShortShift(quickPreview.shift)}
                            </div>
                            {quickPreview.alreadyInQueue && (
                              <span className="badge badge-amber" style={{ marginTop: 4 }}>
                                Already in queue
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </form>
                  </div>
                </>
              ) : (
                /* Viewer Self Check-in Callout */
                <div className="card card-pad">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <QrCode size={18} color="#1d4ed8" />
                    <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>Join This Queue</h3>
                  </div>
                  <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
                    Arrived at the driving ground? Scan the instructor’s QR code or open Check-In with your Roll No to claim your FCFS serial spot.
                  </p>
                  <Link
                    href={`/checkin?token=${encodeURIComponent(activeQueue.qrToken)}`}
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                  >
                    <QrCode size={16} />
                    <span>Open Check-In</span>
                  </Link>
                </div>
              )}

              {/* Skipped / Deferred Students Quick Panel */}
              {skippedList.length > 0 && (
                <div className="card card-pad">
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: 8 }}>
                    Absent / Deferred ({skippedList.length})
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {skippedList.map((s) => (
                      <div
                        key={s.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: 8,
                          borderRadius: 10,
                          background: 'var(--amber-soft)',
                          border: '1px solid var(--amber-border)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                            {s.student.name} ({s.student.rollNo})
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#92400e' }}>
                            Originally #{s.serialNo}
                          </div>
                        </div>
                        {isAdmin && (
                          <button
                            type="button"
                            className="btn btn-emerald btn-sm"
                            onClick={() => handleEntryAction(s.id, 'START', true)}
                          >
                            Start Now
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Alerts Feed */}
              <div className="card card-pad">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 800 }}>Recent Turn Alerts</h3>
                  <span className="badge badge-slate">Live</span>
                </div>
                {activeQueue.alerts.length === 0 ? (
                  <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                    No approaching-turn alerts sent yet.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {activeQueue.alerts.slice(0, 6).map((a) => (
                      <div
                        key={a.id}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 10,
                          background: 'var(--surface-muted)',
                          border: '1px solid var(--border)',
                          fontSize: '0.8rem',
                        }}
                      >
                        <div style={{ fontWeight: 700 }}>
                          {a.student?.name} ({a.student?.rollNo})
                        </div>
                        <div style={{ color: 'var(--ink-secondary)', marginTop: 2 }}>{a.message}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: 3 }}>
                          {formatShortClock(a.createdAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </>
      )}

      {/* QR Code Modal */}
      {showQrModal && activeQueue && (
        <div className="modal-backdrop" onClick={() => setShowQrModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Scan to Join Driving Queue</h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
              {activeQueue.title} · {activeQueue.date}
            </p>
            <div style={{ margin: '18px auto', width: 260, height: 260, display: 'grid', placeItems: 'center', background: '#fff', borderRadius: 16, border: '1px solid var(--border)' }}>
              {qrData ? (
                <img src={qrData.dataUrl} alt="Queue Check-In QR Code" style={{ width: 240, height: 240 }} />
              ) : (
                <RefreshCw size={24} />
              )}
            </div>
            <div className="mono" style={{ fontSize: '0.86rem', fontWeight: 700, marginBottom: 10 }}>
              Session Code: {activeQueue.qrToken}
            </div>
            {qrData && (
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--ink-muted)',
                  wordBreak: 'break-all',
                  padding: '8px 10px',
                  background: 'var(--surface-muted)',
                  borderRadius: 8,
                  marginBottom: 14,
                }}
              >
                {qrData.checkInUrl}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              {qrData && (
                <Link href={`/checkin?token=${encodeURIComponent(activeQueue.qrToken)}`} className="btn btn-primary">
                  Open Check-In Page
                </Link>
              )}
              <button type="button" className="btn btn-outline" onClick={() => setShowQrModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Daily Queue Modal (Admin) */}
      {showCreateModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <CalendarClock size={20} color="#1d4ed8" />
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Create Daily Driving Queue</h2>
            </div>
            <form onSubmit={handleCreateQueue} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label className="label">Queue Title</label>
                <input
                  className="input"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label className="label">Date</label>
                  <input
                    className="input"
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="label">Shift</label>
                  <select
                    className="select"
                    value={newShift}
                    onChange={(e) => setNewShift(e.target.value as ShiftType | 'ALL')}
                  >
                    <option value="SHIFT_1">Shift 1 (Morning · 25)</option>
                    <option value="SHIFT_2">Shift 2 (Afternoon · 25)</option>
                    <option value="ALL">Combined (All 50)</option>
                  </select>
                </div>
              </div>
              <div className="grid-3">
                <div className="field">
                  <label className="label">Start Time</label>
                  <input
                    className="input"
                    type="time"
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="label">Est. End Time</label>
                  <input
                    className="input"
                    type="time"
                    value={newEnd}
                    onChange={(e) => setNewEnd(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="label">Min / Person</label>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={60}
                    value={newMinutes}
                    onChange={(e) => setNewMinutes(Number(e.target.value))}
                    required
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busyAction === 'create'}>
                  Create & Generate QR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Schedule Modal (Admin) */}
      {showEditModal && activeQueue && (
        <div className="modal-backdrop" onClick={() => setShowEditModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <Clock size={20} color="#1d4ed8" />
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Update Daily Schedule & Time</h2>
            </div>
            <form onSubmit={(e) => handleEditQueue(e, false)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label className="label">Queue Title</label>
                <input
                  className="input"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label className="label">Start Time</label>
                  <input
                    className="input"
                    type="time"
                    value={editStart}
                    onChange={(e) => setEditStart(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="label">Estimated End Time</label>
                  <input
                    className="input"
                    type="time"
                    value={editEnd}
                    onChange={(e) => setEditEnd(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="grid-2">
                <div className="field">
                  <label className="label">Minutes Per Student</label>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={60}
                    value={editMinutes}
                    onChange={(e) => setEditMinutes(Number(e.target.value))}
                    required
                  />
                </div>
                <div className="field">
                  <label className="label">Queue Status</label>
                  <select
                    className="select"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as QueueStatus)}
                  >
                    <option value="OPEN">OPEN (Accepting Check-ins)</option>
                    <option value="ACTIVE">ACTIVE (Driving in Progress)</option>
                    <option value="PAUSED">PAUSED (Check-in Paused)</option>
                    <option value="COMPLETED">COMPLETED (Day Ended)</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={(e) => handleEditQueue(e, true)}
                >
                  <RefreshCw size={14} />
                  <span>Save & Rotate QR</span>
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-outline" onClick={() => setShowEditModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={busyAction === 'edit'}>
                    Save Changes
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.error ? 'error' : ''}`} role="alert">
          {toast.msg}
        </div>
      )}
    </AppShell>
  )
}
